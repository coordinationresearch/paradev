import {
	continuationKind,
	displayText,
	readBookkeeping,
	type SessionSnapshot,
	userMessageText,
} from "@superset/chat/core";
import type { Item, UserMessage } from "@superset/chat/protocol";
import { parseAttachmentTags } from "../../../../utils/attachmentTags";
import { messageWords } from "../messageWords";
import { rowMessageId, type TranscriptRow } from "../transcriptRows";

/** A row the arrows stop on. */
export type WalkStop = {
	key: string;
	messageId: string;
	/** The user's message's words; undefined on every other row. */
	words?: string;
	/** Return opens and closes it. */
	folds: boolean;
	/** The row whose Copy button copies it: a reply's is under its last message. */
	copyId?: string;
};

const FOLDS = new Set<Item["kind"]>(["tool_call", "reasoning"]);

function ownWords(
	content: UserMessage,
	harness: string | undefined,
): string | undefined {
	if (continuationKind(content)) return undefined;
	const raw = userMessageText(content);
	return readBookkeeping(harness, raw)
		? undefined
		: messageWords(parseAttachmentTags(raw));
}

/** The chat's rows as the arrows go through them, oldest first. */
export function walkStops(
	rows: readonly TranscriptRow[],
	snapshot: SessionSnapshot,
	isTurnFilesOpen: (turnId: string) => boolean,
): WalkStop[] {
	const footers = new Map<string, string>();
	for (const row of rows) {
		if (row.kind !== "reply_footer") continue;
		for (const id of row.replyIds) footers.set(id, rowMessageId(row));
	}
	return rows.flatMap((row): WalkStop[] => {
		const stop = { key: row.key, messageId: rowMessageId(row), folds: false };
		switch (row.kind) {
			case "working":
			case "reply_footer":
				return [];
			case "changed_files":
				return isTurnFilesOpen(row.turnId) ? [stop] : [];
			case "tool_run":
				return [{ ...stop, folds: true, copyId: stop.messageId }];
			case "outbox":
				return [
					{
						...stop,
						words: messageWords(
							parseAttachmentTags(userMessageText(row.entry)),
						),
					},
				];
			case "item": {
				const { item } = row;
				if (item.kind === "user_message") {
					const words = ownWords(
						item as UserMessage,
						snapshot.session?.harness,
					);
					return [
						words === undefined
							? stop
							: { ...stop, words, copyId: stop.messageId },
					];
				}
				// It draws nothing until there is a thought to read.
				if (item.kind === "reasoning" && !displayText(snapshot, item.id).trim())
					return [];
				const folds = FOLDS.has(item.kind);
				const copyId = folds ? stop.messageId : footers.get(item.id);
				return [{ ...stop, folds, ...(copyId && { copyId }) }];
			}
			default:
				return [stop];
		}
	});
}

/** The place of the user's next message above or below `from`, or -1. */
export function nextOwn(
	stops: readonly WalkStop[],
	from: number,
	direction: 1 | -1,
): number {
	for (let at = from + direction; stops[at]; at += direction)
		if (stops[at]?.words !== undefined) return at;
	return -1;
}
