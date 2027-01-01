import { cn } from "@superset/ui/utils";
import { useCallback, useLayoutEffect, useMemo, useRef } from "react";
import { DashboardSidebarCollapsible } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarCollapsible";
import { DashboardSidebarSectionHeader } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarSectionHeader";
import { DashboardSidebarWorkspaceItem } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarWorkspaceItem";
import type {
	DashboardSidebarPinnedWorkspace,
	DashboardSidebarProject,
	DashboardSidebarWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { type QueuePlaces, useQueuePlaces } from "../../hooks/useQueuePlaces";
import { QUEUE_ROW_ATTRIBUTE } from "../../utils/activeRowScroll";
import { listsStage } from "../../utils/cleanChoices";
import { limitRows, showMoreLabel } from "../../utils/cleanRows";
import { useFleetSettings } from "../../utils/fleetSettings";
import { useFoldedCount } from "../../utils/foldedCounts";
import { holdRows } from "../../utils/holdSidebar";
import { movedRows, showArrivals, withArrivals } from "../../utils/leavingRows";
import { LeavingIdsProvider } from "../../utils/leavingRowsContext";
import { useOpenedFoldersStore } from "../../utils/openedFolders";
import { CopySectionProvider } from "../../utils/openMark";
import { useNumberedRows } from "../../utils/projectNumbers";
import { useCopyRows } from "../../utils/rowPlaces";
import { ShownStageProvider } from "../../utils/shownStageContext";
import {
	FLEET_SECTION_GAP,
	fleetSectionRowClass,
} from "../../utils/sidebarLayout";
import { useTierCollapseStore } from "../../utils/tierCollapse";
import { FleetSectionLabel } from "../FleetSectionLabel";
import { FleetShowMoreButton } from "../FleetShowMoreButton";

/** Its key among the folders opened with "Show N more". */
const QUEUE_FOLDER = "fleet-queue";
/** How many sessions Queue lists before "Show N more". */
const QUEUE_ROWS = 5;
const NO_IDS: ReadonlySet<string> = new Set();
const listOf = (rows: readonly { id: string }[]) =>
	new Map([["queue", rows.map(({ id }) => id)]]);

/**
 * Every session in the order the launcher's queue has them, under Recent
 *.
 * Each is a second copy on one line, as Recent's are, with its stage before the
 * name, since no folder here says it. The first 5 show, and
 * the rest behind "Show N more". The order holds while `isHeld`, as Priority's
 * does. Folded, the header counts the ones that wait on the user.
 * In By project it has only the ones that wait on the user and the stages the user always
 * shows. One list has them under a heading for each kind, in `FleetQueueKinds`.
 */
export function FleetQueueSection({
	pinnedWorkspaces,
	projects,
	folders,
	sessionWorkspaces,
	isHeld,
	isByProject = false,
	onWorkspaceHover,
}: {
	pinnedWorkspaces: DashboardSidebarPinnedWorkspace[];
	projects: DashboardSidebarProject[];
	/** Every project as it is now, for the rows' stages. */
	folders: DashboardSidebarProject[];
	sessionWorkspaces: DashboardSidebarWorkspace[];
	isHeld: boolean;
	isByProject?: boolean;
	onWorkspaceHover: (workspaceId: string) => void | Promise<void>;
}) {
	const { placed, settled, leavingNow } = useQueuePlaces({
		pinnedWorkspaces,
		projects,
		folders,
		sessionWorkspaces,
	});
	const choices = useFleetSettings((state) => state.cleanChoices);
	const [placedRows, settledRows] = useMemo(() => {
		const listed = ({ rows, stageOf }: QueuePlaces) =>
			isByProject
				? rows.filter(({ id }) => listsStage(choices, stageOf.get(id) ?? null))
				: rows;
		return [listed(placed), settled && listed(settled)];
	}, [placed, settled, isByProject, choices]);
	const isFolded = useTierCollapseStore((state) => state.collapsed.queue);
	const toggle = useTierCollapseStore((state) => state.toggle);
	const isOpened = useOpenedFoldersStore((state) =>
		state.ids.includes(QUEUE_FOLDER),
	);
	const toggleOpened = useOpenedFoldersStore((state) => state.toggle);
	const limited = useCallback(
		(rows: readonly DashboardSidebarPinnedWorkspace[]) =>
			limitRows(rows, isOpened, null, QUEUE_ROWS),
		[isOpened],
	);
	const { rows: sorted, arrived } = useMemo(
		() =>
			leavingNow && settledRows
				? withArrivals(placedRows, settledRows, leavingNow.spots, limited)
				: { rows: placedRows, arrived: NO_IDS },
		[placedRows, settledRows, leavingNow, limited],
	);
	/** The ones that wait on the user now, the rows still in their old places included. */
	const { asking, stageOf } = settled ?? placed;
	const last = useRef<DashboardSidebarPinnedWorkspace[] | null>(null);
	const rows = useMemo(
		() => (isHeld ? holdRows(last.current, sorted) : sorted),
		[isHeld, sorted],
	);
	useLayoutEffect(() => {
		last.current = rows;
	}, [rows]);

	const shown = useMemo(
		() => showArrivals(rows, arrived, limited),
		[limited, rows, arrived],
	);
	const leavingIds = useMemo(
		() =>
			leavingNow && settledRows
				? movedRows(
						leavingNow.spots.keys(),
						listOf(shown),
						listOf(limited(settledRows)),
					)
				: NO_IDS,
		[leavingNow, settledRows, shown, limited],
	);
	useCopyRows("queue", isFolded ? null : shown, asking);
	useNumberedRows("queue", shown);
	useFoldedCount("queue", isFolded ? asking.size : null);
	if (rows.length === 0) return null;
	const more = showMoreLabel(
		rows.length,
		shown.length,
		Math.min(rows.length, QUEUE_ROWS),
	);
	return (
		<div
			data-fleet-queue-section=""
			className={cn("[&_[data-fleet-row-prefix]]:hidden", FLEET_SECTION_GAP)}
		>
			<div data-fleet-section="queue">
				<DashboardSidebarSectionHeader
					label={isFolded ? `Queue ${asking.size}` : "Queue"}
					className={fleetSectionRowClass()}
					fleetLabel={(chevron) => (
						<FleetSectionLabel
							section="queue"
							label="Queue"
							counts={isFolded ? { stages: [], total: asking.size } : undefined}
							hoverIcon={chevron}
						/>
					)}
					isCollapsed={isFolded}
					onToggle={() => toggle("queue")}
				/>
			</div>
			<CopySectionProvider value="queue">
				<LeavingIdsProvider value={leavingIds}>
					<DashboardSidebarCollapsible isCollapsed={isFolded}>
						{shown.map((workspace) => (
							<div
								key={workspace.id}
								{...{ [QUEUE_ROW_ATTRIBUTE]: workspace.id }}
							>
								<ShownStageProvider value={stageOf.get(workspace.id) ?? null}>
									<DashboardSidebarWorkspaceItem
										workspace={workspace}
										indentation="top-level"
										pinnedContext={workspace}
										onHoverCardOpen={onWorkspaceHover}
									/>
								</ShownStageProvider>
							</div>
						))}
						{more && (
							<FleetShowMoreButton
								label={more}
								onClick={() => toggleOpened(QUEUE_FOLDER)}
							/>
						)}
					</DashboardSidebarCollapsible>
				</LeavingIdsProvider>
			</CopySectionProvider>
		</div>
	);
}
