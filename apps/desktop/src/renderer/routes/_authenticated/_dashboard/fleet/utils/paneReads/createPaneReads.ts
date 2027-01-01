import type { KeptChats } from "../keptChats";
import { createReadQueue } from "../readQueue";
import type { ChatPlace, readTerminalChat } from "../readTerminalChat";

type PaneRead = (kind: "newer" | "older") => Promise<boolean>;

/** Reads for the panes that show a terminal: one at a time for all of them, never behind a read-ahead. */
export function createPaneReads({
	kept,
	read,
}: {
	kept: Pick<KeptChats, "get" | "read">;
	read: typeof readTerminalChat;
}) {
	const queues = new Map<string, PaneRead>();
	const queueFor = (place: ChatPlace): PaneRead =>
		createReadQueue(async (kind) => {
			const { terminalId } = place;
			for (;;) {
				if (kind === "older" && !kept.get(terminalId)?.hasOlder) return false;
				const isKept = await kept.read(terminalId, (before) =>
					read(place, before, kind, kind === "newer"),
				);
				if (isKept) return true;
			}
		});
	return (place: ChatPlace): PaneRead => {
		const { hostUrl, workspaceId, terminalId } = place;
		const key = [hostUrl, workspaceId, terminalId].join(" ");
		const queue = queues.get(key) ?? queueFor(place);
		queues.set(key, queue);
		return queue;
	};
}
