import { toast } from "@superset/ui/sonner";
import { useCallback } from "react";
import { electronTrpcClient } from "renderer/lib/trpc-client";
import { useOptimisticActions } from "renderer/routes/_authenticated/hooks/useOptimisticActions";
import { useHostWorkspacesReader } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { type PriorityAction, planPriority } from "../../utils/priority";

/** The last change of each workspace, so a second press waits for the first. */
const pending = new Map<string, Promise<void>>();

/**
 * Sets a workspace's priority or pin. The stage hook on the workspace's Mac
 * writes the mark, as it does for the launcher and the chat, because its lock
 * keeps the mark through a stage change. The row shows the result at once.
 */
export function useFleetPriority() {
	const read = useHostWorkspacesReader();
	const { v2Workspaces } = useOptimisticActions();

	return useCallback(
		(workspaceId: string, action: PriorityAction): Promise<void> => {
			const toastId = `fleet-priority-${workspaceId}`;
			const apply = async () => {
				const { cache } = read();
				const currentRow = () => {
					const item = read().workspaces.find(({ id }) => id === workspaceId);
					return (
						item && {
							...item,
							worktreePath: item.worktreePath ?? "",
							worktreeExists: item.worktreeExists ?? true,
						}
					);
				};
				const workspace = currentRow();
				if (!workspace) return;
				let plan = planPriority(workspace, action);
				const { label } = plan;
				if (plan.level) {
					const release = cache.holdWorkspace(workspace, plan.shown);
					try {
						const written = await electronTrpcClient.window.setFleetPriority
							.mutate({
								workspaceId,
								hostId: workspace.hostId,
								level: plan.level,
							})
							.finally(release);
						const tags = written.tags.map((tag) => tag.toLowerCase());
						if (plan.folder === undefined) {
							const row = currentRow();
							if (row)
								cache.upsertWorkspace({ ...row, name: written.name, tags });
						} else {
							plan = planPriority({ name: written.name, tags }, action);
						}
					} catch (error) {
						cache.invalidateHost(workspace.hostId);
						toast.error("Priority not changed", {
							id: toastId,
							description:
								error instanceof Error ? error.message : String(error),
						});
						return;
					}
				}
				if (plan.folder !== undefined) {
					const write = v2Workspaces.updateWorkspace(workspaceId, {
						name: plan.shown.name,
						tags: plan.shown.tags,
					});
					// A failed write shows its own toast.
					const saved = await write?.isPersisted.promise.then(
						() => true,
						() => false,
					);
					if (!saved) return;
				}
				toast.success(label, { id: toastId, duration: 1500 });
			};
			const run = (pending.get(workspaceId) ?? Promise.resolve()).then(apply);
			pending.set(workspaceId, run);
			return run.finally(() => {
				if (pending.get(workspaceId) === run) pending.delete(workspaceId);
			});
		},
		[read, v2Workspaces],
	);
}
