import type { TurnGroup } from "@superset/chat/core";
import type { AgentMessage } from "@superset/chat/protocol";
import { useMemo, useState } from "react";
import type {
	ReplyEnding,
	ReplyEndings,
} from "../../../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/providers/ReplyEndingProvider";
import { closingLine } from "../../../../../../utils/closingLine";
import { replyPurpose } from "../../../../../../utils/replyPurpose";
import { ClosingCard } from "../../components/ClosingCard";
import { endingReply } from "./utils/endingReply";

const byReply = (endings: readonly ReplyEnding[]): ReplyEndings =>
	new Map(endings.map((ending) => [ending.itemId, ending]));

const known = new WeakMap<
	AgentMessage,
	{ ending: ReplyEnding | null; isLatest: boolean }
>();

function endingOf(
	reply: AgentMessage,
	{ turnId, turn }: TurnGroup,
	isLatest: boolean,
): ReplyEnding | null {
	const kept = known.get(reply);
	if (kept?.isLatest === isLatest) return kept.ending;
	const closing = closingLine(reply.text);
	const { purpose, rest } = replyPurpose(closing?.above ?? "");
	const ending = closing && {
		itemId: reply.id,
		text: rest,
		card: (
			<ClosingCard
				at={reply.completedAtMs ?? reply.startedAtMs}
				closing={closing}
				purpose={purpose}
				isLatest={isLatest}
				startedAt={turn?.startedAtMs ?? reply.startedAtMs}
				turnId={turnId}
			/>
		),
	};
	known.set(reply, { ending, isLatest });
	return ending;
}

/** Each finished reply's last line as a card, which stays once the user replies. */
export function useReplyEnding(groups: readonly TurnGroup[]): ReplyEndings {
	const endings = useMemo(
		() =>
			groups.flatMap((group, index) => {
				const reply = endingReply(group);
				return (
					(reply && endingOf(reply, group, index === groups.length - 1)) ?? []
				);
			}),
		[groups],
	);
	// A new map draws every reply again, so one with the same cards is the same map.
	const [kept, setKept] = useState(() => byReply(endings));
	const isSame =
		kept.size === endings.length &&
		endings.every((ending) => kept.get(ending.itemId) === ending);
	if (!isSame) setKept(byReply(endings));
	return kept;
}
