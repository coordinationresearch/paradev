import type { SessionSnapshot, TurnGroup } from "@superset/chat/core";
import type { AgentMessage } from "@superset/chat/protocol";
import { useMemo, useState } from "react";
import type {
	ReplyEnding,
	ReplyEndings,
} from "../../../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/providers/ReplyEndingProvider";
import { responseMarkdown } from "../../../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/utils/replyFooters";
import { closingLine } from "../../../../../../utils/closingLine";
import { replyPurpose } from "../../../../../../utils/replyPurpose";
import { ClosingCard } from "../../components/ClosingCard";
import { endingReply } from "./utils/endingReply";

const byReply = (endings: readonly ReplyEnding[]): ReplyEndings =>
	new Map(endings.map((ending) => [ending.itemId, ending]));

function partsOf(text: string) {
	const closing = closingLine(text);
	return closing && { closing, ...replyPurpose(closing.above) };
}

const parsed = new WeakMap<AgentMessage, ReturnType<typeof partsOf>>();
const drawn = new WeakMap<AgentMessage, { of: string; ending: ReplyEnding }>();

function messageIds(entries: TurnGroup["entries"]): string[] {
	return entries.flatMap((entry) =>
		entry.kind === "item" &&
		entry.item.kind === "agent_message" &&
		!entry.item.parentItemId
			? entry.item.id
			: [],
	);
}

function endingOf(
	reply: AgentMessage,
	{ turnId, turn, entries }: TurnGroup,
	isLatest: boolean,
	snapshot: SessionSnapshot,
): ReplyEnding | null {
	if (!parsed.has(reply)) parsed.set(reply, partsOf(reply.text));
	const parts = parsed.get(reply);
	if (!parts) return null;
	const shown = {
		completedAt: turn?.completedAtMs,
		isLatest,
		response: responseMarkdown(snapshot, messageIds(entries)),
		startedAt: turn?.startedAtMs ?? reply.startedAtMs,
		turnId,
	};
	const of = JSON.stringify(shown);
	const kept = drawn.get(reply);
	if (kept?.of === of) return kept.ending;
	const ending = {
		itemId: reply.id,
		text: parts.rest,
		card: (
			<ClosingCard
				{...shown}
				at={reply.completedAtMs ?? reply.startedAtMs}
				closing={parts.closing}
				purpose={parts.purpose}
			/>
		),
	};
	drawn.set(reply, { of, ending });
	return ending;
}

/** Each finished reply's last line as a card, which stays once the user replies. */
export function useReplyEnding(
	groups: readonly TurnGroup[],
	snapshot: SessionSnapshot,
): ReplyEndings {
	const endings = useMemo(
		() =>
			groups.flatMap((group, index) => {
				const reply = endingReply(group);
				return (
					(reply &&
						endingOf(reply, group, index === groups.length - 1, snapshot)) ??
					[]
				);
			}),
		[groups, snapshot],
	);
	// A new map draws every reply again, so one with the same cards is the same map.
	const [kept, setKept] = useState(() => byReply(endings));
	const isSame =
		kept.size === endings.length &&
		endings.every((ending) => kept.get(ending.itemId) === ending);
	if (!isSame) setKept(byReply(endings));
	return kept;
}
