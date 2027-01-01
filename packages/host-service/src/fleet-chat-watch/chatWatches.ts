import { type FSWatcher, watch } from "node:fs";
import { stat } from "node:fs/promises";

const TIMES = {
	/** An agent often writes a few lines at once. */
	gatherMs: 30,
	/** The soonest after the last notice, since each one costs a read and a draw. */
	gapMs: 250,
	/** A chat on screen is read at least every 3 seconds. */
	keepMs: 10_000,
};

/** What a read of a terminal's chat found. */
export interface ChatRead {
	terminalId: string;
	/** Names the session's file. Another file has another name. */
	file: string;
	path: string;
	/** The file's length when it was read. */
	size: number;
}

/** `size` is from the last read. */
interface ChatWatch extends ChatRead {
	watcher: FSWatcher;
	onWritten: () => void;
	/** Nobody has read the chat since the last notice. */
	isTold: boolean;
	toldAt: number;
	notice?: ReturnType<typeof setTimeout>;
	end?: ReturnType<typeof setTimeout>;
}

/**
 * Says when an agent wrote more of a chat that is on screen, so the app reads it
 * then and not at its next poll. Each read keeps the watch, and allows one notice.
 */
export function createChatWatches({ gatherMs, gapMs, keepMs } = TIMES) {
	const watches = new Map<string, ChatWatch>();

	const close = (terminalId: string) => {
		const chat = watches.get(terminalId);
		if (!chat) return;
		watches.delete(terminalId);
		clearTimeout(chat.notice);
		clearTimeout(chat.end);
		chat.watcher.close();
	};

	const hasMore = async (chat: ChatWatch) => {
		const now = await stat(chat.path).catch(() => null);
		const isOpen = watches.get(chat.terminalId) === chat;
		return isOpen && now !== null && now.size !== chat.size;
	};

	const tellSoon = (chat: ChatWatch) => {
		if (chat.isTold || chat.notice) return;
		const wait = Math.max(gatherMs, chat.toldAt + gapMs - Date.now());
		chat.notice = setTimeout(async () => {
			chat.notice = undefined;
			// The watch also reports what was written just before it began.
			if (!(await hasMore(chat)) || chat.isTold) return;
			chat.isTold = true;
			chat.toldAt = Date.now();
			chat.onWritten();
		}, wait);
		chat.notice.unref?.();
	};

	const open = (read: ChatRead, onWritten: () => void): ChatWatch | null => {
		const { terminalId, path } = read;
		close(terminalId);
		try {
			const watcher = watch(path, { persistent: false }, () => tellSoon(chat));
			const chat: ChatWatch = {
				...read,
				watcher,
				onWritten,
				isTold: false,
				toldAt: 0,
			};
			watcher.on("error", () => {
				if (watches.get(terminalId) === chat) close(terminalId);
			});
			watches.set(terminalId, chat);
			return chat;
		} catch {
			return null;
		}
	};

	return {
		async keep(read: ChatRead, onWritten: () => void): Promise<void> {
			const { terminalId, file, path, size } = read;
			const kept = watches.get(terminalId);
			const isSame = kept?.file === file && kept.path === path;
			const chat = isSame ? kept : open(read, onWritten);
			if (!chat) return;
			chat.onWritten = onWritten;
			chat.size = size;
			chat.isTold = false;
			clearTimeout(chat.end);
			chat.end = setTimeout(() => close(terminalId), keepMs);
			chat.end.unref?.();
			// It can have grown between the read and the watch.
			if (await hasMore(chat)) tellSoon(chat);
		},
		closeAll() {
			for (const terminalId of [...watches.keys()]) close(terminalId);
		},
	};
}

export const chatWatches = createChatWatches();
