import {
	continuationKind,
	readBookkeeping,
	userMessageText,
} from "@superset/chat/core";
import type { UserMessage } from "@superset/chat/protocol";
import { parseAttachmentTags } from "../../../../utils/attachmentTags";
import type { TranscriptRow } from "../transcriptRows";

/** The app's `GROUP_GAP_MS`. */
const RUN_GAP_MS = 10 * 60_000;

type Waiting = {
	/** When a message on its way first showed, since its entry has no time. */
	shownAtMs: (clientId: string) => number;
	/** The message that waits for the reply to end. */
	heldBackId?: string | null;
};

type Sent = Pick<UserMessage, "content" | "clientId" | "from" | "startedAtMs">;

function sentIn(
	row: TranscriptRow | undefined,
	harness: string | undefined,
	shownAtMs: Waiting["shownAtMs"],
): Sent | null {
	let sent: Sent;
	if (row?.kind === "outbox")
		sent = {
			content: row.entry.content,
			clientId: row.entry.clientId,
			startedAtMs: shownAtMs(row.entry.clientId),
		};
	else if (row?.kind === "item" && row.item.kind === "user_message")
		sent = row.item as UserMessage;
	else return null;
	const raw = userMessageText(sent);
	const hasBubble =
		!continuationKind(sent) &&
		!readBookkeeping(harness, raw) &&
		parseAttachmentTags(raw).text.length > 0;
	return hasBubble ? sent : null;
}

function isOnePress({ content }: Sent): boolean {
	return content.some((part) => part.type === "text" && part.isOnePress);
}

/** An automation's name, or the job's that started the session. */
function hasHeading(sent: Sent): boolean {
	return (
		sent.content.some((part) => part.type === "text" && part.startedBy) ||
		Boolean(parseAttachmentTags(userMessageText(sent)).automation)
	);
}

/** The keys of the messages that sit close under the one before, grouped as the app groups a sender's messages. */
export function messageRuns(
	rows: readonly TranscriptRow[],
	harness: string | undefined,
	{ shownAtMs, heldBackId }: Waiting,
): ReadonlySet<string> {
	const joined = new Set<string>();
	let before: Sent | null = null;
	let isBeforeOnItsWay = false;
	for (const row of rows) {
		const sent = sentIn(row, harness, shownAtMs);
		const showsItsOwnStatus = isBeforeOnItsWay && sent?.clientId === heldBackId;
		if (
			sent &&
			before &&
			sent.from === before.from &&
			sent.startedAtMs - before.startedAtMs < RUN_GAP_MS &&
			isOnePress(sent) === isOnePress(before) &&
			!hasHeading(before) &&
			!hasHeading(sent) &&
			!showsItsOwnStatus
		)
			joined.add(row.key);
		before = sent;
		isBeforeOnItsWay = row.kind === "outbox";
	}
	return joined;
}
