import {
	type MouseEvent,
	useCallback,
	useLayoutEffect,
	useMemo,
	useRef,
} from "react";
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
import { prioritySwitches, showsInPriority } from "../../utils/cleanChoices";
import { type CleanLayout, useFleetSettings } from "../../utils/fleetSettings";
import { useGoneMacsStore } from "../../utils/goneMacs";
import { holdRows } from "../../utils/holdSidebar";
import { movedRows, withArrivals } from "../../utils/leavingRows";
import {
	LeavingIdsProvider,
	useLeavingNow,
} from "../../utils/leavingRowsContext";
import { useOpenedFoldersStore } from "../../utils/openedFolders";
import {
	CopySectionProvider,
	useHeaderOpenMark,
	useOpenIdIn,
} from "../../utils/openMark";
import { PriorityRowProvider } from "../../utils/priorityRowContext";
import {
	askingRows,
	foldPriority,
	foldRunning,
	type PriorityRow,
	priorityRows,
} from "../../utils/priorityRows";
import { useNumberedRows } from "../../utils/projectNumbers";
import { useCopyRows } from "../../utils/rowPlaces";
import { ShownStageProvider } from "../../utils/shownStageContext";
import { fleetSectionRowClass } from "../../utils/sidebarLayout";
import { type HeaderStage, rowStageCounts } from "../../utils/stageCounts";
import { useTierCollapseStore } from "../../utils/tierCollapse";
import { FleetSectionLabel } from "../FleetSectionLabel";
import { FleetShowMoreButton } from "../FleetShowMoreButton";

/** Its running rows' key among the folders opened with "Show N more". */
const RUNNING_FOLDER = "fleet-priority-running";
/** The same for its rows past the first ten in clean mode, where running ones aren't folded. */
const CLEAN_FOLDER = "fleet-priority";

const NO_IDS: ReadonlySet<string> = new Set();
const listOf = (rows: readonly PriorityRow[]) =>
	new Map([["priority", rows.map(({ id }) => id)]]);

/**
 * The sessions marked 🚨 or ⭐, above every lane. Each is a
 * second copy: its own row stays in its project, and only that one drags and
 * selects. Gone when nothing is marked.
 * A row is one line, as Recent's and Queue's are, with its mark on its project's icon.
 * The running ones stay behind "Show N running" until the user opens them,
 * and then take their places by mark and stage. The open session's
 * row always shows.
 * Past ten, the rest are behind "Show N more".
 * With a `cleanLayout` it has only the ones that wait on the user and the open
 * session. The others are in their projects, or here in One list when the user shows
 * their stage, or in both when the user presses a count on its header, as on a
 * project's. A stage it always lists has no switch, since
 * those rows are listed nowhere else. With only a switch to show, it is one
 * faint line.
 * The rows keep their places while `isHeld`, as the lanes below do.
 */
export function FleetPrioritySection({
	pinnedWorkspaces,
	projects,
	folders,
	sessionWorkspaces,
	isHeld,
	cleanLayout,
	onWorkspaceHover,
}: {
	pinnedWorkspaces: DashboardSidebarPinnedWorkspace[];
	projects: DashboardSidebarProject[];
	/** Every project as it is now, for the rows' stages. */
	folders: DashboardSidebarProject[];
	sessionWorkspaces: DashboardSidebarWorkspace[];
	isHeld: boolean;
	cleanLayout?: CleanLayout;
	onWorkspaceHover: (workspaceId: string) => void | Promise<void>;
}) {
	const isFolded = useTierCollapseStore((state) => state.collapsed.priority);
	const toggle = useTierCollapseStore((state) => state.toggle);
	const laneOrder = useSidebarLaneOrderStore((state) => state.order);
	const gone = useGoneMacsStore((state) => state.gone);
	const marked = useMemo(
		() =>
			priorityRows(
				pinnedWorkspaces,
				projects,
				sessionWorkspaces,
				laneOrder,
				folders,
				undefined,
				gone,
			),
		[pinnedWorkspaces, projects, sessionWorkspaces, laneOrder, folders, gone],
	);
	const openId = useOpenIdIn(marked);
	const choices = useFleetSettings((state) => state.cleanChoices);
	const listed = useCallback(
		(marked: PriorityRow[]) => {
			if (!cleanLayout) return marked;
			return marked.filter(
				({ id, stage }) =>
					id === openId ||
					showsInPriority(choices, cleanLayout === "list", stage),
			);
		},
		[cleanLayout, choices, openId],
	);
	const leavingNow = useLeavingNow();
	const settledMarked = useMemo(() => {
		if (!leavingNow) return null;
		const { pinnedWorkspaces, groups, sessionWorkspaces } = leavingNow.settled;
		const ids = new Set(marked.map(({ id }) => id));
		return priorityRows(
			pinnedWorkspaces,
			groups,
			sessionWorkspaces,
			laneOrder,
			undefined,
			undefined,
			gone,
		).filter(({ id }) => ids.has(id));
	}, [leavingNow, laneOrder, marked, gone]);
	const settled = useMemo(
		() => settledMarked && listed(settledMarked),
		[settledMarked, listed],
	);
	const foldsRunning = cleanLayout === undefined;
	const folder = foldsRunning ? RUNNING_FOLDER : CLEAN_FOLDER;
	const isOpened = useOpenedFoldersStore((state) => state.ids.includes(folder));
	const fold = useCallback(
		(
			rows: readonly PriorityRow[],
			keep?: readonly { id: string }[],
			openId?: string,
		) =>
			foldPriority(
				rows,
				foldsRunning,
				keep,
				openId,
				cleanLayout && choices.priority,
			),
		[cleanLayout, choices.priority, foldsRunning],
	);
	const sorted = useMemo(() => {
		const placed = listed(marked);
		if (!leavingNow || !settled) return placed;
		return withArrivals(placed, settled, leavingNow.spots, (rows) =>
			isOpened ? rows : fold(rows, [], openId),
		).rows;
	}, [listed, marked, leavingNow, settled, isOpened, fold, openId]);
	const toggleOpened = useOpenedFoldersStore((state) => state.toggle);
	const last = useRef<PriorityRow[] | null>(null);
	const { held, rows } = useMemo(() => {
		const before = isHeld ? last.current : null;
		const held = holdRows(
			before,
			isOpened ? sorted : fold(sorted, before ?? undefined),
		);
		return {
			held,
			rows: holdRows(held, fold(sorted, held, openId)),
		};
	}, [isHeld, isOpened, fold, sorted, openId]);
	useLayoutEffect(() => {
		// Under the pointer, a row shown only while open goes when the user opens another.
		last.current = isHeld ? held : rows;
	}, [isHeld, held, rows]);
	const leavingIds = useMemo(() => {
		if (!leavingNow || !settled) return NO_IDS;
		return movedRows(
			leavingNow.spots.keys(),
			listOf(rows),
			listOf(isOpened ? settled : fold(settled, [], openId)),
		);
	}, [leavingNow, settled, rows, isOpened, fold, openId]);
	const counts = useMemo(
		() =>
			rowStageCounts(
				cleanLayout ? (settledMarked ?? marked) : (settled ?? sorted),
			),
		[cleanLayout, settledMarked, marked, settled, sorted],
	);
	const switches = useMemo(
		() =>
			cleanLayout &&
			prioritySwitches(choices, cleanLayout === "list", counts.stages),
		[cleanLayout, counts, choices],
	);
	const toggleStage = useFleetSettings((state) => state.toggleCleanPriority);
	const asking = useMemo(
		() => askingRows(settled ?? sorted),
		[settled, sorted],
	);
	useCopyRows("priority", isFolded ? null : rows, asking);
	// With every row behind "Show N running", its number still opens the first, which then shows.
	useNumberedRows("priority", rows.length > 0 ? rows : sorted);
	const openMark = useHeaderOpenMark(isFolded, sorted, "priority");
	if (sorted.length === 0 && !switches?.size) return null;
	const pressStage = (event: MouseEvent, stage: HeaderStage) => {
		event.stopPropagation();
		if (isFolded) toggle("priority");
		if (!isFolded || !switches?.get(stage)) toggleStage(stage);
	};
	const folded = sorted.length - rows.length;
	const least = fold(sorted, [], openId);
	const canFold = isOpened && least.length < sorted.length;
	const isOnlyRunning =
		foldsRunning && foldRunning(sorted, [], openId).length === least.length;
	const toggleFolded = () => {
		// The user's click folds them even with the pointer still on the sidebar.
		if (isOpened && last.current) last.current = fold(last.current);
		toggleOpened(folder);
	};
	return (
		<div
			data-fleet-priority-section=""
			className="[&_[data-fleet-row-prefix]]:hidden"
		>
			<div data-fleet-section="priority">
				<DashboardSidebarSectionHeader
					label="Priority"
					className={fleetSectionRowClass(
						openMark !== undefined,
						sorted.length === 0,
					)}
					fleetOpen={openMark}
					fleetLabel={(chevron) => (
						<FleetSectionLabel
							section="priority"
							label="Priority"
							counts={counts}
							switches={switches}
							onStage={switches && pressStage}
							hoverIcon={chevron}
						/>
					)}
					isCollapsed={isFolded}
					onToggle={() => toggle("priority")}
				/>
			</div>
			<LeavingIdsProvider value={leavingIds}>
				<DashboardSidebarCollapsible isCollapsed={isFolded}>
					{rows.map((workspace) => (
						<div
							key={workspace.id}
							{...{ [PRIORITY_ROW_ATTRIBUTE]: workspace.id }}
						>
							<CopySectionProvider value="priority">
								<PriorityRowProvider value={workspace}>
									<ShownStageProvider value={workspace.stage}>
										<DashboardSidebarWorkspaceItem
											workspace={workspace}
											indentation="top-level"
											pinnedContext={workspace}
											onHoverCardOpen={onWorkspaceHover}
										/>
									</ShownStageProvider>
								</PriorityRowProvider>
							</CopySectionProvider>
						</div>
					))}
					{(folded > 0 || canFold) && (
						<FleetShowMoreButton
							label={
								folded > 0
									? `Show ${folded} ${isOnlyRunning ? "running" : "more"}`
									: isOnlyRunning
										? "Hide running"
										: "Show less"
							}
							onClick={toggleFolded}
						/>
					)}
				</DashboardSidebarCollapsible>
			</LeavingIdsProvider>
		</div>
	);
}
