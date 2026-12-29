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
import { limitRows, nextRows, showMoreLabel } from "../../utils/cleanRows";
import { useFoldedCount } from "../../utils/foldedCounts";
import { useGoneMacsStore } from "../../utils/goneMacs";
import { holdRows } from "../../utils/holdSidebar";
import { useOpenedFoldersStore } from "../../utils/openedFolders";
import { CopySectionProvider, useOpenIdIn } from "../../utils/openMark";
import { filedStages, sidebarRows } from "../../utils/priorityRows";
import { useNumberedRows } from "../../utils/projectNumbers";
import { queueRows, useQueueRanks } from "../../utils/queueRows";
import { useCopyRows } from "../../utils/rowPlaces";
import { ShownStageProvider } from "../../utils/shownStageContext";
import {
	FLEET_FOLDER_LIMIT,
	FLEET_SECTION_GAP,
	fleetSectionRowClass,
} from "../../utils/sidebarLayout";
import { useTierCollapseStore } from "../../utils/tierCollapse";
import { FleetSectionLabel } from "../FleetSectionLabel";
import { FleetShowMoreButton } from "../FleetShowMoreButton";

/** Its key among the folders opened with "Show N more". */
const QUEUE_FOLDER = "fleet-queue";
const NEXT_FOLDER = "fleet-next";
/** Next has no projects under it, so it shows more than a folder does. */
const NEXT_LIMIT = 12;
/** A run turns late with no event to announce it. */
const TICK_MS = 30_000;

/**
 * Every session in the order the launcher's queue has them, under Recent
 *.
 * Each is a second copy on one line, as Recent's are, with its stage before the
 * name, since no folder here says it. The first 10 show, and
 * the rest behind "Show N more". The order holds while `isHeld`, as Priority's
 * does. Folded, the header counts the ones that wait on the user.
 * With `onlyAsking`, in clean mode, it is Next: only the ones that wait on the user and
 * the open session.
 */
export function FleetQueueSection({
	pinnedWorkspaces,
	projects,
	folders,
	sessionWorkspaces,
	isHeld,
	onlyAsking = false,
	onWorkspaceHover,
}: {
	pinnedWorkspaces: DashboardSidebarPinnedWorkspace[];
	projects: DashboardSidebarProject[];
	/** Every project as it is now, for the rows' stages. */
	folders: DashboardSidebarProject[];
	sessionWorkspaces: DashboardSidebarWorkspace[];
	isHeld: boolean;
	onlyAsking?: boolean;
	onWorkspaceHover: (workspaceId: string) => void | Promise<void>;
}) {
	const ranks = useQueueRanks((state) => state.ranks);
	const gone = useGoneMacsStore((state) => state.gone);
	const laneOrder = useSidebarLaneOrderStore((state) => state.order);
	const [now, setNow] = useState(Date.now);
	useEffect(() => {
		const timer = setInterval(() => setNow(Date.now()), TICK_MS);
		return () => clearInterval(timer);
	}, []);
	const all = useMemo(
		() => sidebarRows(pinnedWorkspaces, projects, sessionWorkspaces, laneOrder),
		[pinnedWorkspaces, projects, sessionWorkspaces, laneOrder],
	);
	const openId = useOpenIdIn(all) ?? null;
	const sorted = useMemo(() => {
		const queued = queueRows(all, filedStages(folders), ranks, now, gone);
		return onlyAsking
			? { ...queued, rows: nextRows(queued.rows, queued.asking, all, openId) }
			: queued;
	}, [all, folders, ranks, now, gone, onlyAsking, openId]);
	const last = useRef<DashboardSidebarPinnedWorkspace[] | null>(null);
	const rows = useMemo(
		() => (isHeld ? holdRows(last.current, sorted.rows) : sorted.rows),
		[isHeld, sorted],
	);
	useLayoutEffect(() => {
		last.current = rows;
	}, [rows]);

	const { tier, label, folder, limit } = onlyAsking
		? ({
				tier: "next",
				label: "Next",
				folder: NEXT_FOLDER,
				limit: NEXT_LIMIT,
			} as const)
		: ({
				tier: "queue",
				label: "Queue",
				folder: QUEUE_FOLDER,
				limit: FLEET_FOLDER_LIMIT,
			} as const);
	const isFolded = useTierCollapseStore((state) => state.collapsed[tier]);
	const toggle = useTierCollapseStore((state) => state.toggle);
	const isOpened = useOpenedFoldersStore((state) => state.ids.includes(folder));
	const toggleOpened = useOpenedFoldersStore((state) => state.toggle);
	const shown = useMemo(
		() => limitRows(rows, isOpened, onlyAsking ? openId : null, limit),
		[rows, isOpened, onlyAsking, openId, limit],
	);
	useCopyRows("queue", isFolded ? null : shown, sorted.asking);
	useNumberedRows("queue", shown);
	useFoldedCount("queue", isFolded ? sorted.asking.size : null);
	if (rows.length === 0) return null;
	const more = showMoreLabel(rows.length, shown.length, limit);
	return (
		<div
			data-fleet-queue-section=""
			className={cn("[&_[data-fleet-row-prefix]]:hidden", FLEET_SECTION_GAP)}
		>
			<div data-fleet-section="queue">
				<DashboardSidebarSectionHeader
					label={isFolded ? `${label} ${sorted.asking.size}` : label}
					className={fleetSectionRowClass()}
					fleetLabel={(chevron) => (
						<FleetSectionLabel
							section="queue"
							label={label}
							counts={
								isFolded ? { stages: [], total: sorted.asking.size } : undefined
							}
							hoverIcon={chevron}
						/>
					)}
					isCollapsed={isFolded}
					onToggle={() => toggle(tier)}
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
					{more && (
						<FleetShowMoreButton
							label={more}
							onClick={() => toggleOpened(folder)}
						/>
					)}
				</DashboardSidebarCollapsible>
			</CopySectionProvider>
		</div>
	);
}
