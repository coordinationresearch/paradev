import { readName } from "../queue";
import { recentIds } from "../recentSessions";

interface MergeWorkspace {
	id: string;
	name: string;
	projectId: string | null;
	hostId: string;
	type: string;
	archivedAt?: number | null;
}

/**
 * The sessions `workspaceId` can merge into, as Fleet's move command allows:
 * those of its project on its Mac, but never a project's own checkout. The one
 * the user wrote to last comes first, as in Recent. Names leave out the mark and stage
 * icon, which only some sessions have, so they line up.
 */
export function mergeTargets(
	workspaces: readonly MergeWorkspace[],
	workspaceId: string,
	times: Readonly<Record<string, number>>,
): { id: string; name: string }[] {
	const from = workspaces.find(({ id }) => id === workspaceId);
	if (!from?.projectId || from.type !== "worktree") return [];
	const place = new Map(recentIds(times).map((id, at) => [id, at]));
	const last = place.size;
	return workspaces
		.filter(
			({ id, projectId, hostId, type, archivedAt }) =>
				id !== workspaceId &&
				projectId === from.projectId &&
				hostId === from.hostId &&
				type === "worktree" &&
				archivedAt == null,
		)
		.sort((a, b) => (place.get(a.id) ?? last) - (place.get(b.id) ?? last))
		.map(({ id, name }) => ({ id, name: readName(name).title }));
}
