import { useRouterState } from "@tanstack/react-router";
import { useSidebarWorkspaceStatuses } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/providers/DashboardSidebarWorkspaceStatusProvider";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { isWorkspaceRouteActive } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/isWorkspaceRouteActive";
import { getProjectChildrenWorkspaces } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/projectChildren";
import { hasOngoingWork } from "../../utils/ongoing";

/** Whether nothing in a project is ongoing and none of its workspaces is open. */
export function useFleetQuietProject(
	project: DashboardSidebarProject,
): boolean {
	const statuses = useSidebarWorkspaceStatuses();
	const holdsOpenWorkspace = useRouterState({
		select: (state) =>
			getProjectChildrenWorkspaces(project.children).some((workspace) =>
				isWorkspaceRouteActive(state, workspace.id),
			),
	});
	return (
		!holdsOpenWorkspace &&
		!hasOngoingWork(project.children, (workspaceId) => {
			const status = statuses.get(workspaceId)?.status ?? null;
			return status !== null && status !== "review";
		})
	);
}
