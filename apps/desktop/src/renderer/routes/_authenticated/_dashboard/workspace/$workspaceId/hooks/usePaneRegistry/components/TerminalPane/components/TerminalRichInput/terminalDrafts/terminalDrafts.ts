import {
	createPromptInputAttachmentsStore,
	createPromptInputTextStore,
	type PromptInputAttachmentsStore,
	type PromptInputTextStore,
} from "@superset/ui/ai-elements/prompt-input";
import { useCallback, useSyncExternalStore } from "react";
import { EarlyUploads } from "../utils/earlyUploads";

interface TerminalDraft {
	textStore: PromptInputTextStore;
	attachmentsStore: PromptInputAttachmentsStore;
	uploads: EarlyUploads;
	/** How many messages have left the box and may still come back to it. */
	sending: number;
	sendingListeners: Set<() => void>;
}

/**
 * Unsent drafts keyed by terminalId, module-scoped so a draft survives the
 * pane being re-pointed at another terminal (session dropdown, tab switch
 * reusing the mounted pane) and comes back when the user returns. Fleet: the
 * chat view's box has the same draft, and a send that fails after the view
 * changed puts its words back in the box that is there now.
 */
const draftsByTerminalId = new Map<string, TerminalDraft>();

export function draftOf(terminalId: string): TerminalDraft {
	const draft = draftsByTerminalId.get(terminalId) ?? {
		textStore: createPromptInputTextStore(),
		attachmentsStore: createPromptInputAttachmentsStore(),
		uploads: new EarlyUploads(),
		sending: 0,
		sendingListeners: new Set(),
	};
	draftsByTerminalId.set(terminalId, draft);
	return draft;
}

/** Fleet: puts words in front of what the box holds. */
export function addToDraft(terminalId: string, words: string) {
	const { textStore } = draftOf(terminalId);
	textStore.set([words, textStore.get()].filter(Boolean).join("\n"));
}

/** Fleet: a message is on its way from the box, until the function it returns is called. */
export function sendingDraft(terminalId: string): () => void {
	const draft = draftOf(terminalId);
	const add = (count: number) => {
		draft.sending += count;
		for (const listener of draft.sendingListeners) listener();
	};
	add(1);
	return () => add(-1);
}

/** Fleet: the box has no text or files, and none of its messages is on its way. */
export function isTerminalDraftEmpty(terminalId: string): boolean {
	const { textStore, attachmentsStore, sending } = draftOf(terminalId);
	return (
		textStore.get() === "" &&
		attachmentsStore.get().length === 0 &&
		sending === 0
	);
}

/** Fleet: `isTerminalDraftEmpty`, as it changes. */
export function useIsDraftEmpty(terminalId: string): boolean {
	const subscribe = useCallback(
		(listener: () => void) => {
			const { textStore, attachmentsStore, sendingListeners } =
				draftOf(terminalId);
			const ends = [
				textStore.subscribe(listener),
				attachmentsStore.subscribe(listener),
				() => sendingListeners.delete(listener),
			];
			sendingListeners.add(listener);
			return () => {
				for (const end of ends) end();
			};
		},
		[terminalId],
	);
	return useSyncExternalStore(subscribe, () =>
		isTerminalDraftEmpty(terminalId),
	);
}
