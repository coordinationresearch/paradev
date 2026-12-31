import type { TurnGroup } from "@superset/chat/core";
import {
	type AgentMessage,
	type Item,
	isKnownItem,
} from "@superset/chat/protocol";

function isError(item: Item): boolean {
	return (
		isKnownItem(item) && item.kind === "notice" && item.noticeKind === "error"
	);
}

/** The reply a turn ended on. One that was stopped or failed didn't end on its reply. */
export function endingReply({ turn, entries }: TurnGroup): AgentMessage | null {
	if (turn?.status !== "completed") return null;
	const entry = entries.findLast(
		(entry) =>
			entry.kind === "item" &&
			(entry.item.kind === "agent_message" || isError(entry.item)),
	);
	return entry?.kind === "item" && entry.item.kind === "agent_message"
		? (entry.item as AgentMessage)
		: null;
}
