interface MovingWorkspace {
	id: string;
	projectId: string | null;
	hostId: string;
	type: string;
}

/**
 * The projects on its Mac that `workspaceId` can move to, as Fleet's move
 * command allows: a project's own checkout stays where it is. The project the user
 * wrote in last comes first, then the rest by name, then the hidden ones.
 */
export function projectTargets<Project extends { id: string; name: string }>(
	projects: readonly Project[],
	workspaces: readonly MovingWorkspace[],
	workspaceId: string,
	times: Readonly<Record<string, number>>,
	isHidden: (projectId: string) => boolean,
): { shown: Project[]; hidden: Project[] } {
	const from = workspaces.find(({ id }) => id === workspaceId);
	if (!from?.projectId || from.type !== "worktree")
		return { shown: [], hidden: [] };
	const wrote = new Map<string, number>();
	for (const { id, projectId } of workspaces) {
		if (!projectId) continue;
		wrote.set(projectId, Math.max(wrote.get(projectId) ?? 0, times[id] ?? 0));
	}
	const ordered = projects
		.filter(({ id }) => id !== from.projectId)
		.sort(
			(a, b) =>
				(wrote.get(b.id) ?? 0) - (wrote.get(a.id) ?? 0) ||
				a.name.localeCompare(b.name),
		);
	return {
		shown: ordered.filter(({ id }) => !isHidden(id)),
		hidden: ordered.filter(({ id }) => isHidden(id)),
	};
}
