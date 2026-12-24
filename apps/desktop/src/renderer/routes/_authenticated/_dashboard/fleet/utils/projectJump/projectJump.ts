import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { getProjectChildrenWorkspaces } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/projectChildren";

/**
 * The workspace ⌘⇧↑ (-1) or ⌘⇧↓ (1) opens in the nearest project that way,
 * wrapping at the ends:
 * the one last open there (`lastIn`), or the first row on screen when that one
 * isn't on screen. `canOpen` says whether a row is on screen, so
 * a collapsed project, or one whose folders are all collapsed, is passed
 * over. From a workspace in no project shown, such as a session, it starts at
 * the near end of the list. Null when no other project has a row on screen.
 */
export function pickProjectJump(
	projects: readonly DashboardSidebarProject[],
	currentProjectId: string | null,
	direction: 1 | -1,
	canOpen: (workspaceId: string) => boolean,
	lastIn: (projectId: string) => string | undefined,
): string | null {
	const count = projects.length;
	const at = projects.findIndex((project) => project.id === currentProjectId);
	const start = at === -1 && direction === -1 ? count : at;
	for (let step = 1; step <= count; step++) {
		const index = (start + direction * step + count * 2) % count;
		if (index === at) continue;
		const project = projects[index] as DashboardSidebarProject;
		const shown = getProjectChildrenWorkspaces(project.children).filter(
			(workspace) => canOpen(workspace.id),
		);
		const last = lastIn(project.id);
		const row = shown.find((workspace) => workspace.id === last) ?? shown[0];
		if (row) return row.id;
	}
	return null;
}
