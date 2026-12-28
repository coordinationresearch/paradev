import { cn } from "@superset/ui/utils";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { DashboardSidebarCollapsible } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarCollapsible";
import { DashboardSidebarSectionHeader } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarSectionHeader";
import { DashboardSidebarWorkspaceItem } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarWorkspaceItem";
import type {
	DashboardSidebarPinnedWorkspace,
	DashboardSidebarProject,
	DashboardSidebarWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { useSidebarLaneOrderStore } from "renderer/stores/sidebar-lane-order";
import { QUEUE_ROW_ATTRIBUTE } from "../../utils/activeRowScroll";
import { holdRows } from "../../utils/holdSidebar";
import { useOpenedFoldersStore } from "../../utils/openedFolders";
import { CopySectionProvider } from "../../utils/openMark";
import { filedStages, sidebarRows } from "../../utils/priorityRows";
import { useNumberedRows } from "../../utils/projectNumbers";
import { queueRows, useQueueRanks } from "../../utils/queueRows";
import { useCopyRows } from "../../utils/rowPlaces";
import { ShownStageProvider } from "../../utils/shownStageContext";
import {
	FLEET_FOLDER_LIMIT,
	FLEET_SECTION_GAP,
	fleetFolderControl,
	fleetSectionRowClass,
} from "../../utils/sidebarLayout";
import { useTierCollapseStore } from "../../utils/tierCollapse";
import { FleetSectionLabel } from "../FleetSectionLabel";
import { FleetShowMoreButton } from "../FleetShowMoreButton";

/** Its key among the folders opened with "Show N more". */
const QUEUE_FOLDER = "fleet-queue";
/** A run turns late with no event to announce it. */
const TICK_MS = 30_000;

/**
 * Every session in the order the launcher's queue has them, under Recent
 *.
 * Each is a second copy on one line, as Recent's are, with its stage before the
 * name, since no folder here says it. The first 10 show, and
 * the rest behind "Show N more". The order holds while `isHeld`, as Priority's
 * does. Folded, the header counts the ones that wait on the user.
 */
export function FleetQueueSection({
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
	const ranks = useQueueRanks((state) => state.ranks);
	const laneOrder = useSidebarLaneOrderStore((state) => state.order);
	const [now, setNow] = useState(Date.now);
	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), TICK_MS);
		return () => clearInterval(timer);
	}, []);
	const sorted = useMemo(
		() =>
			queueRows(
				sidebarRows(pinnedWorkspaces, projects, sessionWorkspaces, laneOrder),
				filedStages(folders),
				ranks,
				now,
			),
		[
			pinnedWorkspaces,
			projects,
			sessionWorkspaces,
			laneOrder,
			folders,
			ranks,
			now,
		],
	);
	const last = useRef<DashboardSidebarPinnedWorkspace[] | null>(null);
	const rows = useMemo(
		() => (isHeld ? holdRows(last.current, sorted.rows) : sorted.rows),
		[isHeld, sorted],
	);
	useLayoutEffect(() => {
		last.current = rows;
	}, [rows]);

	const isFolded = useTierCollapseStore((state) => state.collapsed.queue);
	const toggle = useTierCollapseStore((state) => state.toggle);
	const isOpened = useOpenedFoldersStore((state) =>
		state.ids.includes(QUEUE_FOLDER),
	);
	const toggleOpened = useOpenedFoldersStore((state) => state.toggle);
	const shown = isOpened ? rows : rows.slice(0, FLEET_FOLDER_LIMIT);
	useCopyRows("queue", isFolded ? null : shown, sorted.asking);
	useNumberedRows("queue", shown);
	if (rows.length === 0) return null;
	const control = fleetFolderControl(
		shown.length - 1,
		rows.length,
		isOpened,
		false,
	);
	return (
		<div
			data-fleet-queue-section=""
			data-fleet-level=""
			className={cn("[&_[data-fleet-row-prefix]]:hidden", FLEET_SECTION_GAP)}
		>
			<div data-fleet-section="queue">
				<DashboardSidebarSectionHeader
					label={isFolded ? `Queue ${sorted.asking.size}` : "Queue"}
					className={fleetSectionRowClass()}
					fleetLabel={(chevron) => (
						<FleetSectionLabel
							section="queue"
							label="Queue"
							counts={
								isFolded ? { stages: [], total: sorted.asking.size } : undefined
							}
							hoverIcon={chevron}
						/>
					)}
					isCollapsed={isFolded}
					onToggle={() => toggle("queue")}
				/>
			</div>
			<CopySectionProvider value="queue">
				<DashboardSidebarCollapsible isCollapsed={isFolded}>
					{shown.map((workspace) => (
						<div
							key={workspace.id}
							{...{ [QUEUE_ROW_ATTRIBUTE]: workspace.id }}
						>
							<ShownStageProvider
								value={sorted.stageOf.get(workspace.id) ?? null}
							>
								<DashboardSidebarWorkspaceItem
									workspace={workspace}
									indentation="top-level"
									pinnedContext={workspace}
									onHoverCardOpen={onWorkspaceHover}
								/>
							</ShownStageProvider>
						</div>
					))}
					{control && (
						<FleetShowMoreButton
							label={control.label}
							onClick={() => toggleOpened(QUEUE_FOLDER)}
						/>
					)}
				</DashboardSidebarCollapsible>
			</CopySectionProvider>
		</div>
	);
}
