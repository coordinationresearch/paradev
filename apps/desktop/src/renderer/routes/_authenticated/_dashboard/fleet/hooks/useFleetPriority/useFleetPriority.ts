import { toast } from "@superset/ui/sonner";
import { useCallback } from "react";
import { electronTrpcClient } from "renderer/lib/trpc-client";
import { useOptimisticActions } from "renderer/routes/_authenticated/hooks/useOptimisticActions";
import { useHostWorkspacesReader } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import {
	type PriorityAction,
	type PriorityPlan,
	planPriority,
	priorityState,
} from "../../utils/priority";

/** How long a Mac may take before the toast says it's being waited for. */
const SLOW_MS = 8_000;

/** The Mac's name. The list is on this Mac, so it answers offline. */
async function macName(hostId: string): Promise<string> {
	const hosts = await electronTrpcClient.window.getFleetHosts
		.query()
		.catch(() => null);
	return hosts?.[hostId]?.name ?? "that Mac";
}

/** The last change of each workspace, for a pin pressed after it. */
const pending = new Map<string, Promise<void>>();
/** The folder write under way for each workspace, for a mark pressed after it. */
const writing = new Map<string, Promise<unknown>>();
/**
 * The newest mark pressed for each workspace, which replaces all before it.
 * `before` is the row as its Mac last confirmed it, until the mark settles.
 */
const newest = new Map<
	string,
	{ before?: Pick<PriorityPlan["shown"], "name" | "tags"> }
>();

/**
 * Sets a workspace's priority or pin. The stage hook on the workspace's Mac
 * writes the mark, as it does for the launcher and the chat, because its lock
 * keeps the mark through a stage change. The row shows the result at once, and
 * keeps it while a Mac that can't be reached is tried again for five minutes.
 * What a press does is decided when it's pressed, from what the row shows.
 */
export function useFleetPriority() {
	const read = useHostWorkspacesReader();
	const { v2Workspaces } = useOptimisticActions();

	return useCallback(
		(workspaceId: string, action: PriorityAction): Promise<void> => {
			const toastId = `fleet-priority-${workspaceId}`;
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
			const pressed = currentRow();
			if (!pressed) return Promise.resolve();
			const { hostId } = pressed;
			const plan = planPriority(pressed, action);
			const { label, level } = plan;
			if (level) {
				newest.set(workspaceId, {
					before: newest.get(workspaceId)?.before ?? {
						name: pressed.name,
						tags: [...(pressed.tags ?? [])],
					},
				});
			}
			const mark = newest.get(workspaceId);
			const replaced = () => newest.get(workspaceId) !== mark;

			// An updated toast keeps the waiting one's description unless it's cleared.
			const showDone = (title: string) =>
				toast.success(title, {
					id: toastId,
					description: undefined,
					duration: 1500,
				});

			const writeFolder = async ({ shown }: PriorityPlan) => {
				// A failed write shows its own toast.
				const saved = v2Workspaces
					.updateWorkspace(workspaceId, { name: shown.name, tags: shown.tags })
					?.isPersisted.promise.then(
						() => true,
						() => false,
					);
				if (!saved) return false;
				writing.set(workspaceId, saved);
				const done = await saved;
				if (writing.get(workspaceId) === saved) writing.delete(workspaceId);
				return done;
			};

			const setMark = async (level: NonNullable<PriorityPlan["level"]>) => {
				const release = cache.holdWorkspace(pressed, plan.shown);
				let answered = false;
				const slow = setTimeout(async () => {
					const mac = await macName(hostId);
					if (answered || replaced()) return;
					toast.loading(`Waiting for ${mac} to answer`, {
						id: toastId,
						description: "The change goes through once it does.",
					});
				}, SLOW_MS);
				const settle = () => {
					answered = true;
					clearTimeout(slow);
					release();
				};
				// Without the network: a refetch would need the same bad link.
				const putBack = () => {
					const row = currentRow();
					if (row && mark?.before)
						cache.upsertWorkspace({ ...row, ...mark.before });
					cache.invalidateHost(hostId);
				};
				try {
					await writing.get(workspaceId);
					if (replaced()) return;
					const written = await electronTrpcClient.window.setFleetPriority
						.mutate({ workspaceId, hostId, level })
						.finally(settle);
					if (replaced()) return;
					if (!written) {
						// A newer change from another window or Mac replaced this one.
						putBack();
						toast.dismiss(toastId);
						return;
					}
					const now = {
						name: written.name,
						tags: written.tags.map((tag) => tag.toLowerCase()),
					};
					const row = currentRow();
					if (row) cache.upsertWorkspace({ ...row, ...now });
					// A pin press that carries a level is always an unpin.
					if (action === "pinned" && priorityState(now).pinned) {
						const saved = await writeFolder(planPriority(now, action));
						if (replaced()) return;
						if (!saved) {
							toast.dismiss(toastId);
							return;
						}
					}
					showDone(label);
				} catch (error) {
					if (replaced()) return;
					putBack();
					toast.error("Couldn't set priority", {
						id: toastId,
						description: error instanceof Error ? error.message : String(error),
					});
				} finally {
					settle();
					if (mark && !replaced()) mark.before = undefined;
				}
			};

			const setFolder = async () => {
				await pending.get(workspaceId);
				const row = currentRow();
				if (!row || replaced()) return;
				// The change before it may have failed, or left the row there already.
				const next = planPriority(row, action);
				if (next.level || next.folder !== plan.folder) return;
				if (await writeFolder(next)) showDone(label);
			};

			const run = level ? setMark(level) : setFolder();
			pending.set(workspaceId, run);
			return run.finally(() => {
				if (pending.get(workspaceId) === run) pending.delete(workspaceId);
			});
		},
		[read, v2Workspaces],
	);
}
