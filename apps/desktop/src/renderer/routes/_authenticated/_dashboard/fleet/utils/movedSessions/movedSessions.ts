import type { HostWorkspaceItem } from "renderer/hooks/host-workspaces/useHostWorkspaces";

type Session = Pick<
	HostWorkspaceItem,
	"id" | "projectId" | "branch" | "type" | "archivedAt"
>;

const placeOf = ({
	projectId,
	branch,
	type,
}: Pick<Session, "projectId" | "branch" | "type">) =>
	type === "worktree" && projectId && branch ? `${projectId}\n${branch}` : null;

/**
 * Where each session that moved to another Mac is now, by the ID it left. A
 * move archives the old workspace and makes one on the same branch.
 */
export function movedSessions(
	sessions: readonly Session[],
): ReadonlyMap<string, string> {
	const here = new Map<string, string | null>();
	for (const session of sessions) {
		const place = placeOf(session);
		if (place === null || session.archivedAt != null) continue;
		here.set(place, here.has(place) ? null : session.id);
	}
	const moved = new Map<string, string>();
	for (const session of sessions) {
		const place = placeOf(session);
		const now = place !== null && here.get(place);
		if (now && session.archivedAt != null) moved.set(session.id, now);
	}
	return moved;
}

type Made = Pick<HostWorkspaceItem, "hostId" | "createdAt">;

/** How long before the new workspace is made a move can archive the old one. */
const MOVE_MS = 5 * 60_000;

/**
 * Whether a session came from another Mac's workspace on its branch: an older one
 * that is still open, or was archived about when this one was made. One
 * archived long before is only a branch used again.
 */
export function hasEarlierPlace(
	session: Omit<Session, "archivedAt"> & Made,
	sessions: readonly (Session & Made)[],
): boolean {
	const place = placeOf(session);
	if (place === null) return false;
	const madeAt = new Date(session.createdAt).getTime();
	return sessions.some(
		(other) =>
			other.hostId !== session.hostId &&
			placeOf(other) === place &&
			new Date(other.createdAt).getTime() < madeAt &&
			(other.archivedAt == null ||
				new Date(other.archivedAt).getTime() > madeAt - MOVE_MS),
	);
}
