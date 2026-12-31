import type { TerminalChat } from "../terminalChat";

/** Null when its agent has written none. */
type Chat = TerminalChat | null;

/** The chats this window has read, by terminal. Panes draw them from here. */
export function createKeptChats(most: number) {
	/** The one used last is at the end, and the first goes when there are too many. */
	const chats = new Map<string, Chat>();
	const changes = new Map<string, number>();
	const watchers = new Map<string, Set<() => void>>();

	const putLast = (terminalId: string, chat: Chat) => {
		chats.delete(terminalId);
		chats.set(terminalId, chat);
	};
	const dropOldest = () => {
		for (const terminalId of chats.keys()) {
			if (chats.size <= most) return;
			if (!watchers.has(terminalId)) chats.delete(terminalId);
		}
	};

	return {
		/** Undefined until it's read. */
		get: (terminalId: string): Chat | undefined => chats.get(terminalId),
		/**
		 * The only way a chat changes. False when another read changed it first:
		 * nothing says which of two overlapping answers is newer.
		 */
		async read(
			terminalId: string,
			readAfter: (before: Chat) => Promise<Chat>,
		): Promise<boolean> {
			const before = chats.get(terminalId) ?? null;
			const change = changes.get(terminalId) ?? 0;
			const after = await readAfter(before);
			if ((changes.get(terminalId) ?? 0) !== change) return false;
			const isSame = after !== null && after === before;
			if (!isSame) changes.set(terminalId, change + 1);
			putLast(terminalId, after);
			dropOldest();
			for (const watcher of watchers.get(terminalId) ?? []) watcher();
			return true;
		},
		/** Counts these as just used, so others go first. */
		touch(terminalIds: Iterable<string>) {
			for (const terminalId of terminalIds) {
				const chat = chats.get(terminalId);
				if (chat !== undefined) putLast(terminalId, chat);
			}
		},
		/** A watched chat is never dropped. */
		watch(terminalId: string, watcher: () => void) {
			const others = watchers.get(terminalId) ?? [];
			watchers.set(terminalId, new Set([...others, watcher]));
			return () => {
				const left = new Set(watchers.get(terminalId));
				left.delete(watcher);
				if (left.size > 0) watchers.set(terminalId, left);
				else watchers.delete(terminalId);
			};
		},
	};
}

export type KeptChats = ReturnType<typeof createKeptChats>;

/** More than are read ahead, so the ones the user opened himself stay too. */
export const keptChats = createKeptChats(180);
