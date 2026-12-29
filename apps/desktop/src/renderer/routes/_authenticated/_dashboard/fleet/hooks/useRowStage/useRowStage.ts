import { useHostWorkspacesSelector } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { queueStage, type Stage } from "../../utils/queue";

/** A sidebar row's stage. The row's own data has no tags, so its folder's comes from the host's list. */
export function useRowStage(
	workspace: { id: string; name: string } | null,
): Stage | null {
	return useHostWorkspacesSelector((list) =>
		workspace
			? queueStage({
					name: workspace.name,
					tags: list.findWorkspace(workspace.id)?.tags,
				})
			: null,
	);
}
