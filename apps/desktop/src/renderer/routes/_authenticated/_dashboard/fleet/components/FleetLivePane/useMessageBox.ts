import {
	type ClipboardEvent,
	type KeyboardEvent,
	useCallback,
	useEffect,
	useEffectEvent,
	useRef,
	useState,
} from "react";
import { readForChat, readUpTo } from "renderer/lib/terminal/agent-reads";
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
import { seenEvents } from "../../hooks/useTerminalChat/seenEvents";
import { messagesOnScreen } from "../../utils/messagesOnScreen";
import { useWaitingMessagesStore } from "../../utils/waitingMessages";
import type { MessageQueue } from "./messageQueue";
import { useHasWaited } from "./useHasWaited";
import type { OwnBox } from "./waitingBox";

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
	afterMs,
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
	afterMs: number;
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
	const hasWaited = useHasWaited(isWaiting, afterMs);

	// An agent's terminal can ask for a password too, as `sudo` does in it.
	const mayBeSecret = () => {
		if (copy?.typed?.secret) return true;
		const terminal = terminalRuntimeRegistry.getTerminal(terminalId, paneId);
		return terminal ? asksForSecret(terminal) : true;
	};
	const ownBoxRef = useRef<OwnBox | null>(null);
	const [hasOwnBox, setHasOwnBox] = useState(false);
	const takeOver = useCallback((own: OwnBox) => {
		ownBoxRef.current = own;
		setHasOwnBox(true);
		return () => {
			ownBoxRef.current = null;
			setHasOwnBox(false);
		};
	}, []);

	// Keys typed as a live link died continue what the agent's own box holds.
	const continuesLive = attached && copy?.typed != null;
	const canQueue =
		canWait && hostId !== null && agent !== null && !continuesLive;
	const isOffered = canQueue && isWaiting && hasWaited && !mayBeSecret();
	const chatTakes = hasOwnBox && agent?.sessionId != null;
	const isShown =
		showsTerminal &&
		hostId !== null &&
		((isOffered && !chatTakes) || message !== null);
	// While it goes out the box takes nothing, so keys wait as keys.
	const takesKeys =
		(isShown || (isOffered && chatTakes)) &&
		copy !== null &&
		message?.status !== "sending" &&
		!continuesLive &&
		!mayBeSecret();

	// Going out, it gives the terminal its full height back before the agent
	// answers, since growing under an agent that is drawing leaves its lines
	// doubled for a moment.
	const isLeaving =
		message?.status === "sending" ||
		(message?.status === "waiting" && copy === null && !isOlderMac);

	const inputRef = useRef<HTMLTextAreaElement>(null);
	const target: WaitingTarget = {
		terminalId,
		workspaceId,
		hostId: hostId ?? "",
		sessionId: agent?.sessionId ?? null,
	};
	const store = useWaitingMessagesStore.getState;
	const write = (text: string) => store().write(target, text);
	/** The chat can be behind the terminal's copy, so a reply it lacks isn't read. */
	const readInChat = (sessionId: string | undefined) => {
		const read = readForChat(
			savedCopies.agentOf(terminalId),
			sessionId,
			copy?.savedAt ?? null,
		);
		const isUnseen =
			typeof read === "number" && read > (seenEvents.get(terminalId) ?? 0);
		return isUnseen ? null : read;
	};
	const submit = (text = message?.text ?? "") =>
		store().submit(
			target,
			text,
			copy ? readUpTo(savedCopies.agentOf(terminalId), copy.savedAt) : "live",
		);
	const add: MessageQueue["add"] = async (text, sessionId) => {
		const read = readInChat(sessionId);
		if (!canQueue || mayBeSecret() || read === undefined) return "refused";
		const queued = await store()
			.queue({ ...target, sessionId: sessionId ?? null }, text, read)
			.catch(() => "unsaved" as const);
		return queued === "unsaved" ? "refused" : queued;
	};
	const takeTurn = async () => {
		const turn = await store().takeTurn(terminalId);
		if (turn === null) return null;
		return () => void store().endTurn(terminalId, turn).catch(console.warn);
	};
	const sendAgain = () => {
		if (!message) return;
		const read = readInChat(message.sessionId ?? undefined) ?? null;
		store().submit(target, message.text, read, message.rev);
	};
	const takeBack = () => store().takeBack(terminalId);
	const focusEnd = () => {
		if (ownBoxRef.current) return ownBoxRef.current.focus();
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
		if (ownBoxRef.current) ownBoxRef.current.addText(text);
		else {
			const all = message ? `${message.text}\n${text}` : text;
			if (sends) submit(all);
			else write(all);
		}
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
			if (ownBoxRef.current) return;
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
		if (ownBoxRef.current) ownBoxRef.current.addText(text);
		else write(`${message?.text ?? ""}${text}`);
		focusEnd();
	};

	return {
		hasWaited,
		queue: {
			isOpen: isOffered && chatTakes && message === null,
			add,
			takeTurn,
		},
		capture: { onKeyDownCapture, onPasteCapture },
		takeOver,
		hasOwnBox,
		sendAgain,
		takeBack,
		box: isShown
			? {
					message,
					isLive: copy === null,
					isOver: isLeaving,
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
