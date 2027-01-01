import type { FleetSaid } from "shared/types/fleet-said";
import type { DashboardSidebarWorkspace } from "../../../components/DashboardSidebar/types";

/** Whether a row's hover card would say more than the row and its branch. */
export function hoverCardHasNews(
	workspace: DashboardSidebarWorkspace,
	said: FleetSaid | null,
	madeByDev: boolean,
): boolean {
	return !!(
		said?.line ||
		said?.asked ||
		said?.kind === "failed" ||
		madeByDev ||
		workspace.pullRequest ||
		workspace.taskId ||
		workspace.needsRebase ||
		workspace.previewUrl ||
		workspace.hostType === "cloud"
	);
}
