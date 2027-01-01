import { useHostWorkspacesReader } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { mergeTargets } from "../../utils/mergeTargets";
import { useRecentSessionsStore } from "../../utils/recentSessions";
import { useFleetMerge } from "../useFleetMerge";

/** The sessions a session can merge into. */
export function useMergeChoices(workspaceId: string) {
	const merge = useFleetMerge();
	const { workspaces } = useHostWorkspacesReader()();
	const hostId = workspaces.find(({ id }) => id === workspaceId)?.hostId;
	return {
		sessions: hostId
			? mergeTargets(
					workspaces,
					workspaceId,
					useRecentSessionsStore.getState().times,
				)
			: [],
		mergeInto: ({ id, name }: { id: string; name: string }) => {
			if (hostId) merge({ workspaceId, hostId, into: id, name });
		},
	};
}
