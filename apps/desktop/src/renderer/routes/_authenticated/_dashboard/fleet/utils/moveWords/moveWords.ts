import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { terminalRuntimeRegistry } from "renderer/lib/terminal/terminal-runtime-registry";
import { draftOf } from "../../../workspace/$workspaceId/hooks/usePaneRegistry/components/TerminalPane/components/TerminalRichInput/terminalDrafts";
import { useChatDraftsStore } from "../chatDrafts";
import { isTypedIn, takeWords } from "../takeWords";

/** By terminal. A second move waits, so no word is taken twice. */
const moving = new Map<string, Promise<void>>();

interface Move {
	hostUrl: string | null;
	workspaceId: string;
	terminalId: string;
	terminalInstanceId: string;
	agentId: "claude" | "codex";
	/**
	 * The chat just opened, so what the user types in its empty box goes on from these
	 * words. Only words this window saw the user type move then: looking at a chat
	 * must not empty a box the user types in elsewhere.
	 */
	isOpening: boolean;
}

/**
 * Moves words the user typed in the terminal and didn't send to the chat's message
 * box. There the user can see them, and nothing the user sends runs into them. When it
 * can't, they stay where they are.
 */
export function moveWords(move: Move): Promise<void> {
	const { terminalId } = move;
	const before = moving.get(terminalId) ?? Promise.resolve();
	const moved = before
		.then(() => moveNow(move))
		.catch((error) => {
			console.error("[fleet] moving words to the chat failed", error);
		})
		.finally(() => {
			if (moving.get(terminalId) === moved) moving.delete(terminalId);
		});
	moving.set(terminalId, moved);
	return moved;
}

async function moveNow({
	hostUrl,
	workspaceId,
	terminalId,
	terminalInstanceId,
	agentId,
	isOpening,
}: Move) {
	const { drafts, holds } = useChatDraftsStore.getState();
	const typed = drafts[workspaceId]?.[terminalId] ?? "";
	const terminal = terminalRuntimeRegistry.getTerminal(
		terminalId,
		terminalInstanceId,
	);
	const isTyped = () => terminal && isTypedIn(terminal, agentId);
	const isSurelyHis = () => {
		const shows = isTyped();
		return isOpening && shows ? null : shows;
	};
	if (!hostUrl) return;
	if (!typed.trim() && (isOpening || !isTyped())) return;
	// Then the box holds a message on its way.
	if (terminalRuntimeRegistry.areKeysHeld(terminalId, terminalInstanceId)) {
		return;
	}
	const { textStore } = draftOf(terminalId);
	const isNext = isOpening && textStore.get() === "";
	const release = terminalRuntimeRegistry.holdKeys(
		terminalId,
		terminalInstanceId,
	);
	try {
		const { words, left } = await takeWords({
			client: getHostServiceClientByUrl(hostUrl),
			workspaceId,
			terminalId,
			agentId,
			typed,
			isTyped: isSurelyHis,
		});
		if (words !== null) {
			const since = textStore.get();
			textStore.set(
				isNext ? words + since : [words, since].filter(Boolean).join("\n"),
			);
		}
		if (left !== null) holds(workspaceId, terminalId, left);
	} finally {
		release(true);
	}
}
