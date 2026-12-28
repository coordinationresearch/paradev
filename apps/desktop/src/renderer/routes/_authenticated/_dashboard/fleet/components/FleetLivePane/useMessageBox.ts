import {
	type ClipboardEvent,
	type KeyboardEvent,
	useEffect,
	useEffectEvent,
	useRef,
	useState,
} from "react";
import { readUpTo } from "renderer/lib/terminal/agent-reads";
import { savedCopies } from "renderer/lib/terminal/saved-copies-files";
import {
	type SavedCopy,
	terminalRuntimeRegistry,
} from "renderer/lib/terminal/terminal-runtime-registry";
import {
	asksForSecret,
	draftFromKeys,
} from "renderer/lib/terminal/terminal-typed-keys";
import type { WaitingTarget } from "shared/types/waiting-messages";
import { messagesOnScreen } from "../../utils/messagesOnScreen";
import { useWaitingMessagesStore } from "../../utils/waitingMessages";

/** A Mac back sooner than this needs no box. Keys typed meanwhile move into it. */
const BOX_AFTER_MS = 3_000;

function isTerminalInput(target: EventTarget): boolean {
	return (
		target instanceof Element &&
		target.classList.contains("xterm-helper-textarea")
	);
}

/**
 * The message box under a saved copy of an agent's session, or null without
 * one. What the user types or pastes on the copy goes to it. A shell's keys wait as
 * keys, since a command isn't a message.
 */
export function useMessageBox({
	terminalId,
	paneId,
	workspaceId,
	hostId,
	copy,
	attached,
	canWait,
	showsTerminal,
}: {
	terminalId: string;
	paneId: string;
	workspaceId: string;
	hostId: string | null;
	copy: SavedCopy | null;
	attached: boolean;
	/** The terminal hasn't ended, and its Mac is one the background sender reads. */
	canWait: boolean;
	/** The pane draws the terminal, and with it the box. */
	showsTerminal: boolean;
}) {
	// An older copy doesn't say what is in its terminal. Its keys wait as keys.
	const agent = savedCopies.agentOf(terminalId) ?? null;
	const message = useWaitingMessagesStore(
		(state) => state.messages[terminalId] ?? null,
	);
	const isKept = useWaitingMessagesStore((state) => state.isKept);
	const isOlderMac = useWaitingMessagesStore(
		({ olderMacs }) => hostId !== null && olderMacs.has(hostId),
	);
	const isWaiting = copy?.phase === "waiting";
	const [hasWaited, setHasWaited] = useState(false);
	useEffect(() => {
		if (!isWaiting) return;
		const timer = setTimeout(() => setHasWaited(true), BOX_AFTER_MS);
		return () => {
			clearTimeout(timer);
			setHasWaited(false);
		};
	}, [isWaiting]);

	// An agent's terminal can ask for a password too, as `sudo` does in it.
	const mayBeSecret = () => {
		if (copy?.typed?.secret) return true;
		const terminal = terminalRuntimeRegistry.getTerminal(terminalId, paneId);
		return terminal ? asksForSecret(terminal) : true;
	};
	// Keys typed as a live link died continue what the agent's own box holds.
	const continuesLive = attached && copy?.typed != null;
	const isOffered =
		canWait &&
		isWaiting &&
		hasWaited &&
		agent !== null &&
		!continuesLive &&
		!mayBeSecret();
	const isShown =
		showsTerminal && hostId !== null && (isOffered || message !== null);
	// While it goes out the box takes nothing, so keys wait as keys.
	const takesKeys =
		isShown &&
		copy !== null &&
		message?.status !== "sending" &&
		!continuesLive &&
		!mayBeSecret();

	const inputRef = useRef<HTMLTextAreaElement>(null);
	const target: WaitingTarget = {
		terminalId,
		workspaceId,
		hostId: hostId ?? "",
		sessionId: agent?.sessionId ?? null,
	};
	const store = useWaitingMessagesStore.getState;
	const write = (text: string) => store().write(target, text);
	const submit = (text = message?.text ?? "") =>
		store().submit(
			target,
			text,
			copy ? readUpTo(savedCopies.agentOf(terminalId), copy.savedAt) : "live",
		);
	const focusEnd = () => {
		const input = inputRef.current;
		if (!input) return;
		input.focus();
		input.setSelectionRange(input.value.length, input.value.length);
	};

	const takeKeys = useEffectEvent(() => {
		const hadFocus =
			document.activeElement !== null &&
			document.activeElement ===
				terminalRuntimeRegistry.getTerminal(terminalId, paneId)?.textarea;
		if (hadFocus) focusEnd();
		const typed = terminalRuntimeRegistry.takeTypedKeys(terminalId, paneId);
		if (!typed) return;
		const { text, sends } = draftFromKeys(typed.data);
		if (!text.trim()) return;
		const all = message ? `${message.text}\n${text}` : text;
		if (sends) submit(all);
		else write(all);
		if (hadFocus) focusEnd();
	});
	useEffect(() => {
		if (!takesKeys) return;
		terminalRuntimeRegistry.setKeepsNoKeys(terminalId, true, paneId);
		takeKeys();
		// One cursor, where the typing goes.
		const terminal = terminalRuntimeRegistry.getTerminal(terminalId, paneId);
		const cursor = terminal?.options.cursorInactiveStyle;
		if (terminal) terminal.options.cursorInactiveStyle = "none";
		return () => {
			terminalRuntimeRegistry.setKeepsNoKeys(terminalId, false, paneId);
			if (terminal) terminal.options.cursorInactiveStyle = cursor;
		};
	}, [takesKeys, terminalId, paneId]);

	// A focused box that goes away never blurs, and leaves nothing focused.
	useEffect(() => {
		if (!isShown) return;
		messagesOnScreen.add(terminalId);
		const input = inputRef.current;
		return () => {
			messagesOnScreen.delete(terminalId);
			const { activeElement } = document;
			if (activeElement !== input && activeElement !== document.body) return;
			terminalRuntimeRegistry.getTerminal(terminalId, paneId)?.focus();
		};
	}, [isShown, terminalId, paneId]);

	/** Moves to the box before the browser types the key, so the box gets it. */
	const onKeyDownCapture = (event: KeyboardEvent) => {
		if (!takesKeys || !isTerminalInput(event.target)) return;
		if (event.metaKey || event.ctrlKey || event.key.length !== 1) return;
		event.stopPropagation();
		focusEnd();
	};
	const onPasteCapture = (event: ClipboardEvent) => {
		if (!takesKeys || !isTerminalInput(event.target)) return;
		event.preventDefault();
		event.stopPropagation();
		const text = event.clipboardData.getData("text/plain");
		if (!text) return;
		write(`${message?.text ?? ""}${text}`);
		focusEnd();
	};

	return {
		capture: { onKeyDownCapture, onPasteCapture },
		box: isShown
			? {
					message,
					isLive: copy === null,
					inputRef,
					onWrite: write,
					onSubmit: () => submit(),
					onDiscard: () => store().discard(terminalId),
					isKept,
					isOlderMac,
				}
			: null,
	};
}
