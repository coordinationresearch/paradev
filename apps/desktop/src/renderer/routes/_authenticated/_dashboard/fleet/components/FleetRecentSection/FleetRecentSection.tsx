import { cn } from "@superset/ui/utils";
import { useEffect, useMemo, useState } from "react";
import { DashboardSidebarCollapsible } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarCollapsible";
import { DashboardSidebarSectionHeader } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarSectionHeader";
import { DashboardSidebarWorkspaceItem } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarWorkspaceItem";
import type {
	DashboardSidebarPinnedWorkspace,
	DashboardSidebarProject,
	DashboardSidebarWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { useSidebarLaneOrderStore } from "renderer/stores/sidebar-lane-order";
import { RECENT_ROW_ATTRIBUTE } from "../../utils/activeRowScroll";
import { useFoldedCount } from "../../utils/foldedCounts";
import { idsOnGoneMacs, useGoneMacsStore } from "../../utils/goneMacs";
import {
	LeavingIdsProvider,
	useLeavingNow,
} from "../../utils/leavingRowsContext";
import { useOpenedFoldersStore } from "../../utils/openedFolders";
import { CopySectionProvider } from "../../utils/openMark";
import { filedStages, sidebarRows } from "../../utils/priorityRows";
import { useNumberedRows } from "../../utils/projectNumbers";
import { readName } from "../../utils/queue";
import {
	RECENT_ROWS,
	recentIds,
	recentRows,
	recentTimes,
	useRecentSessionsStore,
} from "../../utils/recentSessions";
import { useCopyRows } from "../../utils/rowPlaces";
import { ShownStageProvider } from "../../utils/shownStageContext";
import {
	FLEET_SECTION_GAP,
	fleetFolderControl,
	fleetSectionRowClass,
} from "../../utils/sidebarLayout";
import { useTierCollapseStore } from "../../utils/tierCollapse";
import { WorkingSinceProvider } from "../../utils/workingSinceContext";
import { FleetSectionLabel } from "../FleetSectionLabel";
import { FleetShowMoreButton } from "../FleetShowMoreButton";

/** Its key among the folders opened with "Show N more". */
const NO_IDS: ReadonlySet<string> = new Set();
const RECENT_FOLDER = "fleet-recent";
const TICK_MS = 30_000;

/**
 * The sessions the user last wrote to and the ones made lately, under Priority.
 * Opening one doesn't count. Each is a second copy, as Priority's are,
 * on one line with its project as an icon and its stage before the name. A
 * working one shows how long ago the user wrote to it until it says when it reports
 * back. The order holds while the pointer is
 * on it, since one the user writes to moves to the top. The first 5 show, and up to
 * 25 behind "Show N more". Those on a Mac that is gone go last. Gone
 * with no rows.
 */
export function FleetRecentSection({
	pinnedWorkspaces,
	projects,
	folders,
	sessionWorkspaces,
	onWorkspaceHover,
}: {
	pinnedWorkspaces: DashboardSidebarPinnedWorkspace[];
	projects: DashboardSidebarProject[];
	/** Every project as it is now, for the rows' stages. */
	folders: DashboardSidebarProject[];
	sessionWorkspaces: DashboardSidebarWorkspace[];
	onWorkspaceHover: (workspaceId: string) => void | Promise<void>;
}) {
	const times = useRecentSessionsStore((state) => state.times);
	const began = useRecentSessionsStore((state) => state.began);
	const laneOrder = useSidebarLaneOrderStore((state) => state.order);
	const all = useMemo(
		() => sidebarRows(pinnedWorkspaces, projects, sessionWorkspaces, laneOrder),
		[pinnedWorkspaces, projects, sessionWorkspaces, laneOrder],
	);
	const [now, setNow] = useState(Date.now);
	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), TICK_MS);
		return () => clearInterval(timer);
	}, []);
	const since = useMemo(
		() => recentTimes(times, began, all, now),
		[times, began, all, now],
	);
	const leavingNow = useLeavingNow();
	const settled = leavingNow?.settled.groups ?? folders;
	const stages = useMemo(() => filedStages(settled), [settled]);
	const gone = useGoneMacsStore((state) => state.gone);
	const goneIds = useMemo(() => idsOnGoneMacs(all, gone), [all, gone]);
	const [held, setHeld] = useState<{
		times: typeof since;
		goneIds: typeof goneIds;
	} | null>(null);

	const shownTimes = held?.times ?? since;
	const shownGoneIds = held?.goneIds ?? goneIds;
	const order = useMemo(() => recentIds(shownTimes), [shownTimes]);
	const rows = useMemo(
		() => recentRows(order, all, shownGoneIds),
		[order, all, shownGoneIds],
	);
	const isFolded = useTierCollapseStore((state) => state.collapsed.recent);
	const toggle = useTierCollapseStore((state) => state.toggle);
	const isOpened = useOpenedFoldersStore((state) =>
		state.ids.includes(RECENT_FOLDER),
	);
	const toggleOpened = useOpenedFoldersStore((state) => state.toggle);
	const shown = useMemo(
		() => (isOpened ? rows : rows.slice(0, RECENT_ROWS)),
		[isOpened, rows],
	);
	useCopyRows("recent", isFolded ? null : shown, undefined, shownTimes);
	useNumberedRows("recent", shown);
	useFoldedCount("recent", isFolded ? shown.length : null);
	if (rows.length === 0) return null;
	const control = fleetFolderControl(
		shown.length - 1,
		rows.length,
		isOpened,
		false,
		RECENT_ROWS,
	);
	return (
		<div
			data-fleet-recent-section=""
			className={cn("[&_[data-fleet-row-prefix]]:hidden", FLEET_SECTION_GAP)}
			onPointerEnter={() =>
				setHeld({ times: shownTimes, goneIds: shownGoneIds })
			}
			onPointerLeave={() => setHeld(null)}
		>
			<div data-fleet-section="recent">
				<DashboardSidebarSectionHeader
					label={isFolded ? `Recent ${shown.length}` : "Recent"}
					className={fleetSectionRowClass()}
					fleetLabel={(chevron) => (
						<FleetSectionLabel
							section="recent"
							label="Recent"
							counts={
								isFolded ? { stages: [], total: shown.length } : undefined
							}
							hoverIcon={chevron}
						/>
					)}
					isCollapsed={isFolded}
					onToggle={() => toggle("recent")}
				/>
			</div>
			<CopySectionProvider value="recent">
				<LeavingIdsProvider value={NO_IDS}>
					<DashboardSidebarCollapsible isCollapsed={isFolded}>
						{shown.map((workspace) => {
							const { name } =
								leavingNow?.spots.get(workspace.id)?.workspace ?? workspace;
							const stage = stages.get(workspace.id) ?? readName(name).stage;
							const at = since[workspace.id];
							return (
								<div
									key={workspace.id}
									{...{ [RECENT_ROW_ATTRIBUTE]: workspace.id }}
								>
									<ShownStageProvider value={stage}>
										<WorkingSinceProvider
											value={
												stage === "running" && at !== undefined
													? { at, now }
													: null
											}
										>
											<DashboardSidebarWorkspaceItem
												workspace={workspace}
												indentation="top-level"
												pinnedContext={workspace}
												onHoverCardOpen={onWorkspaceHover}
											/>
										</WorkingSinceProvider>
									</ShownStageProvider>
								</div>
							);
						})}
						{control && (
							<FleetShowMoreButton
								label={control.label}
								onClick={() => toggleOpened(RECENT_FOLDER)}
							/>
						)}
					</DashboardSidebarCollapsible>
				</LeavingIdsProvider>
			</CopySectionProvider>
		</div>
	);
}
