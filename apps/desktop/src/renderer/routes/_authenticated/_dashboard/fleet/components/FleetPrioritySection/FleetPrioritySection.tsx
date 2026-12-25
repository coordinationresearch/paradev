import { useLayoutEffect, useMemo, useRef } from "react";
import { DashboardSidebarCollapsible } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarCollapsible";
import { DashboardSidebarSectionHeader } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarSectionHeader";
import { DashboardSidebarWorkspaceItem } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarWorkspaceItem";
import type {
	DashboardSidebarPinnedWorkspace,
	DashboardSidebarProject,
	DashboardSidebarWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { useSidebarLaneOrderStore } from "renderer/stores/sidebar-lane-order";
import { PRIORITY_ROW_ATTRIBUTE } from "../../utils/activeRowScroll";
import { holdRows } from "../../utils/holdSidebar";
import { PriorityRowProvider } from "../../utils/priorityRowContext";
import { type PriorityRow, priorityRows } from "../../utils/priorityRows";
import { useCopyRows } from "../../utils/rowPlaces";
import { fleetSectionRowClass } from "../../utils/sidebarLayout";
import { rowStageCounts } from "../../utils/stageCounts";
import { useTierCollapseStore } from "../../utils/tierCollapse";
import { FleetSectionLabel } from "../FleetSectionLabel";

/**
 * The sessions marked 🚨 or ⭐, above every lane. Each is a
 * second copy: its own row stays in its project, and only that one drags and
 * selects. Gone when nothing is marked.
 * The rows keep their places while `isHeld`, as the lanes below do.
 */
export function FleetPrioritySection({
	pinnedWorkspaces,
	projects,
	folders,
	sessionWorkspaces,
	isHeld,
	onWorkspaceHover,
}: {
	pinnedWorkspaces: DashboardSidebarPinnedWorkspace[];
	projects: DashboardSidebarProject[];
	/** Every project as it is now, for the rows' stages. */
	folders: DashboardSidebarProject[];
	sessionWorkspaces: DashboardSidebarWorkspace[];
	isHeld: boolean;
	onWorkspaceHover: (workspaceId: string) => void | Promise<void>;
}) {
	const isFolded = useTierCollapseStore((state) => state.collapsed.priority);
	const toggle = useTierCollapseStore((state) => state.toggle);
	const laneOrder = useSidebarLaneOrderStore((state) => state.order);
	const sorted = useMemo(
		() =>
			priorityRows(
				pinnedWorkspaces,
				projects,
				sessionWorkspaces,
				laneOrder,
				folders,
			),
		[pinnedWorkspaces, projects, sessionWorkspaces, laneOrder, folders],
	);
	const last = useRef<PriorityRow[] | null>(null);
	const rows = useMemo(
		() => (isHeld ? holdRows(last.current, sorted) : sorted),
		[isHeld, sorted],
	);
	useLayoutEffect(() => {
		last.current = rows;
	}, [rows]);
	const counts = useMemo(() => rowStageCounts(rows), [rows]);
	useCopyRows("priority", isFolded ? null : rows);
	if (rows.length === 0) return null;
	return (
		<div
			data-fleet-priority-section=""
			className={isFolded ? "mb-2" : undefined}
		>
			<div data-fleet-section="priority">
				<DashboardSidebarSectionHeader
					label="Priority"
					className={fleetSectionRowClass()}
					fleetLabel={(chevron) => (
						<FleetSectionLabel
							section="priority"
							label="Priority"
							counts={counts}
							hoverIcon={chevron}
						/>
					)}
					isCollapsed={isFolded}
					onToggle={() => toggle("priority")}
				/>
			</div>
			<DashboardSidebarCollapsible isCollapsed={isFolded}>
				{rows.map((workspace) => (
					<div
						key={workspace.id}
						{...{ [PRIORITY_ROW_ATTRIBUTE]: workspace.id }}
					>
						<PriorityRowProvider value={workspace}>
							<DashboardSidebarWorkspaceItem
								workspace={workspace}
								indentation="top-level"
								onHoverCardOpen={onWorkspaceHover}
							/>
						</PriorityRowProvider>
					</div>
				))}
			</DashboardSidebarCollapsible>
		</div>
	);
}
