import { useCallback } from "react";
import { useHostWorkspacesReader } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { markWhenNamed } from "../../utils/markWhenNamed";
import type { Priority } from "../../utils/queue";
import { useFleetPriority } from "../useFleetPriority";

/** Puts the mark picked in New Workspace on the workspace it created. */
export function useFleetMarkNew() {
	const read = useHostWorkspacesReader();
	const setPriority = useFleetPriority();
	return useCallback(
		(workspaceId: string, level: Priority) =>
			markWhenNamed(level, {
				row: () => read().workspaces.find(({ id }) => id === workspaceId),
				mark: () => setPriority(workspaceId, level),
			}),
		[read, setPriority],
	);
}
