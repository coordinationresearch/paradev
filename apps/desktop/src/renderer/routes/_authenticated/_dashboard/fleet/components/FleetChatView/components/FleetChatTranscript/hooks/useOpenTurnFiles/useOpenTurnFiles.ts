import type { TurnGroup } from "@superset/chat/core";
import { useMemo, useState } from "react";
import type { ReplyEndings } from "../../../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/providers/ReplyEndingProvider";
import type { TurnFiles } from "../../../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/providers/TurnFilesProvider";
import { turnChangedFiles } from "../../../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/utils/turnChangedFiles";
import { endingReply } from "../useReplyEnding/utils/endingReply";

const NONE: readonly string[] = [];
const changed = new WeakMap<TurnGroup, readonly string[]>();

function pathsIn(group: TurnGroup): readonly string[] {
	const known = changed.get(group);
	if (known) return known;
	const calls = group.entries.flatMap((entry) =>
		entry.kind === "tool_run" ? entry.items : [],
	);
	const paths = turnChangedFiles(calls).map(({ path }) => path);
	changed.set(group, paths);
	return paths;
}

/** The files each turn changed, and which turns' lists the user opened. */
export function useOpenTurnFiles(
	groups: readonly TurnGroup[],
	endings: ReplyEndings,
): TurnFiles {
	const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
	return useMemo(() => {
		const byTurn = new Map(groups.map((group) => [group.turnId, group]));
		const last = groups.at(-1);
		const reply = last && endingReply(last);
		return {
			pathsOf: (turnId) => {
				const group = byTurn.get(turnId);
				return group ? pathsIn(group) : NONE;
			},
			cardTurnId: last && reply && endings.has(reply.id) ? last.turnId : null,
			isOpen: (turnId) => opened.has(turnId),
			toggle: (turnId) =>
				setOpened((before) => {
					const after = new Set(before);
					if (!after.delete(turnId)) after.add(turnId);
					return after;
				}),
		};
	}, [groups, endings, opened]);
}
