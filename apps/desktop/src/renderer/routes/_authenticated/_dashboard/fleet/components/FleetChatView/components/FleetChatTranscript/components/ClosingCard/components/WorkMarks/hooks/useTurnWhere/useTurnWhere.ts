import { workspaceTrpc } from "@superset/workspace-client";
import { useSessionPagesHere } from "../../../../../../providers/SessionPagesProvider";
import { isSettled, keepKnown, type TurnWhere } from "../../utils/turnWhere";

/** A land or an install shows on the card within about this. */
const AGAIN_MS = 60_000;
const NOTHING: TurnWhere = {};

/** Read until nothing about it can change, while the chat is the one the user's in. */
export function useTurnWhere(
	paths: readonly string[],
	startedAt: number,
): TurnWhere {
	const { workspaceId, isActive } = useSessionPagesHere();
	const { data } = workspaceTrpc.terminalAgents.turnWhere.useQuery(
		{ workspaceId, files: [...paths], since: startedAt },
		{
			enabled: (query) =>
				paths.length > 0 && (isActive || query.state.data === undefined),
			staleTime: ({ state }) =>
				state.data && isSettled(state.data)
					? Number.POSITIVE_INFINITY
					: AGAIN_MS,
			refetchInterval: ({ state }) =>
				isActive && !(state.data && isSettled(state.data)) && AGAIN_MS,
			structuralSharing: (before, now) =>
				keepKnown(before as TurnWhere | undefined, now as TurnWhere),
			// A host from before this has no answer, and the next read comes in a minute.
			retry: false,
		},
	);
	return data ?? NOTHING;
}
