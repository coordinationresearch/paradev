import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useMatchRoute } from "renderer/hooks/useMatchRoute";
import { useHotkey } from "renderer/hotkeys";
import { reportRendererError } from "renderer/lib/report-renderer-error";
import type {
	DashboardSidebarProject,
	DashboardSidebarWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { getProjectChildrenWorkspaces } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/projectChildren";
import { useDeletingWorkspacesStore } from "renderer/routes/_authenticated/_dashboard/stores/deletingWorkspacesStore";
import { navigateToWorkspace } from "renderer/routes/_authenticated/_dashboard/utils/workspace-navigation";
import { useLastInProjectStore } from "../../utils/lastInProject";
import { pickProjectJump } from "../../utils/projectJump";
import { useRowPlacesStore } from "../../utils/rowPlaces";

/**
 * ⌘⇧↑ and ⌘⇧↓ open the previous or next project at the workspace last open in
 * it, as ⌘↑ and ⌘↓ do for workspaces. `projects` is the
 * list as drawn, `shownIds` the rows on screen and `goneIds` those on a Mac that
 * is gone, which it passes over. Nothing is expanded.
 */
export function useProjectJump(
	projects: readonly DashboardSidebarProject[],
	pinned: readonly DashboardSidebarWorkspace[],
	shownIds: ReadonlySet<string>,
	goneIds: ReadonlySet<string>,
): void {
	const navigate = useNavigate();
	const matchRoute = useMatchRoute();
	const match = matchRoute({ to: "/workspace/$workspaceId", fuzzy: true });
	const currentId = match === false ? null : match.workspaceId;

	const drawnInId = projects.find((project) =>
		getProjectChildrenWorkspaces(project.children).some(
			(workspace) => workspace.id === currentId,
		),
	)?.id;
	useEffect(() => {
		if (drawnInId && currentId)
			useLastInProjectStore.getState().remember(drawnInId, currentId);
	}, [drawnInId, currentId]);

	const jump = (direction: 1 | -1) => {
		if (!currentId) return;
		// A pinned row is drawn outside its project but still belongs to it.
		const projectId =
			drawnInId ??
			pinned.find((workspace) => workspace.id === currentId)?.projectId ??
			null;
		const { deletingIds } = useDeletingWorkspacesStore.getState();
		const { byProject } = useLastInProjectStore.getState();
		const target = pickProjectJump(
			projects,
			projectId,
			direction,
			(id) => shownIds.has(id) && !goneIds.has(id) && !deletingIds.has(id),
			(id) => byProject[id],
		);
		if (target) {
			useRowPlacesStore.getState().enter("lanes", target);
			void navigateToWorkspace(target, navigate).catch((error) => {
				useRowPlacesStore.getState().failed(target);
				reportRendererError(error);
			});
		}
	};

	useHotkey("PREV_PROJECT", () => jump(-1));
	useHotkey("NEXT_PROJECT", () => jump(1));
}
