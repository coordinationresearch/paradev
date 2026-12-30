import type { DashboardSidebarProjectChild } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import type { FolderStage } from "../orderSidebar";
import { workspaceStage } from "../stageCounts";

const ONGOING: ReadonlySet<FolderStage> = new Set([
	"quick",
	"grill",
	"peek",
	"review",
	"running",
	"scheduled",
]);

/**
 * Whether a project has work in progress: a workspace at a stage that isn't
 * Done or Parked, one still being made, or one whose agent is busy. Plain
 * checkouts such as main and local don't count.
 */
export function hasOngoingWork(
	children: readonly DashboardSidebarProjectChild[],
	isAgentBusy: (workspaceId: string) => boolean,
): boolean {
	return children.some((child) => {
		const folder = child.type === "section" ? child.section.name : null;
		const workspaces =
			child.type === "section" ? child.section.workspaces : [child.workspace];
		return workspaces.some((workspace) => {
			const stage = workspaceStage(workspace.name, folder);
			return (
				(stage !== null && ONGOING.has(stage)) ||
				workspace.pendingTransaction !== null ||
				isAgentBusy(workspace.id)
			);
		});
	});
}
