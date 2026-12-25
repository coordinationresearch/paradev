import { fleetFoldsRow } from "renderer/routes/_authenticated/_dashboard/fleet/utils/sidebarLayout";
import type { DashboardSidebarProjectChild } from "../../types";

interface SelectableLane {
	isCollapsed: boolean;
	children: readonly DashboardSidebarProjectChild[];
}

/**
 * Ids of the rows a bulk selection may hold: every row the sidebar shows
 * right now. A row hidden by a collapsed lane or a collapsed group must leave
 * the selection, or bulk actions (Delete included) would act on rows the
 * user cannot see. Fleet: so must a row behind "Show N more", unless its
 * folder is in `openedFolderIds`.
 */
export function collectSelectableWorkspaceIds(
	lanes: readonly SelectableLane[],
	openedFolderIds: ReadonlySet<string> = new Set(),
): Set<string> {
	const ids = new Set<string>();
	for (const lane of lanes) {
		if (lane.isCollapsed) continue;
		for (const child of lane.children) {
			const workspaces =
				child.type === "workspace"
					? [child.workspace]
					: child.section.isCollapsed
						? []
						: child.section.workspaces.filter(
								(_, index, all) =>
									!fleetFoldsRow(
										index,
										all.length,
										openedFolderIds.has(child.section.id),
										false,
									),
							);
			for (const workspace of workspaces) {
				if (workspace.pendingTransaction?.type !== "insert") {
					ids.add(workspace.id);
				}
			}
		}
	}
	return ids;
}
