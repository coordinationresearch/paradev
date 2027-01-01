import { useCallback, useEffect, useMemo, useState } from "react";
import type {
	DashboardSidebarPinnedWorkspace,
	DashboardSidebarProject,
	DashboardSidebarWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { useSidebarLaneOrderStore } from "renderer/stores/sidebar-lane-order";
import { useGoneMacsStore } from "../../utils/goneMacs";
import { type LeavingNow, useLeavingNow } from "../../utils/leavingRowsContext";
import type { FolderStage } from "../../utils/orderSidebar";
import { filedStages, sidebarRows } from "../../utils/priorityRows";
import { readName } from "../../utils/queue";
import { queueRows, useQueueRanks } from "../../utils/queueRows";

/** A run turns late with no event to announce it. */
const TICK_MS = 30_000;

export interface QueuePlaces {
	/** Every session in the sidebar. */
	all: DashboardSidebarPinnedWorkspace[];
	/** The ones the launcher's queue has, in its order. */
	rows: DashboardSidebarPinnedWorkspace[];
	stageOf: ReadonlyMap<string, FolderStage>;
	/** The ones that wait on the user. */
	asking: ReadonlySet<string>;
}

/**
 * The launcher's queue over the sidebar's sessions: `placed` with each row whose
 * stage just changed still in its old place, and `settled` with it in its new
 * one, null while no row waits to move.
 */
export function useQueuePlaces({
	pinnedWorkspaces,
	projects,
	folders,
	sessionWorkspaces,
}: {
	pinnedWorkspaces: DashboardSidebarPinnedWorkspace[];
	projects: DashboardSidebarProject[];
	/** Every project as it is now, for the rows' stages. */
	folders: DashboardSidebarProject[];
	sessionWorkspaces: DashboardSidebarWorkspace[];
}): {
	placed: QueuePlaces;
	settled: QueuePlaces | null;
	leavingNow: LeavingNow | null;
} {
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
	const place = useCallback(
		(
			all: DashboardSidebarPinnedWorkspace[],
			folders: DashboardSidebarProject[],
		): QueuePlaces => {
			const filed = filedStages(folders);
			const { rows, asking } = queueRows(all, filed, ranks, now, gone);
			const stageOf = new Map(
				all.flatMap(({ id, name }) => {
					const stage = filed.get(id) ?? readName(name).stage;
					return stage === null ? [] : [[id, stage] as const];
				}),
			);
			return { all, rows, stageOf, asking };
		},
		[ranks, now, gone],
	);
	const placed = useMemo(() => place(all, folders), [place, all, folders]);
	const leavingNow = useLeavingNow();
	const settled = useMemo(() => {
		if (!leavingNow) return null;
		const { pinnedWorkspaces, groups, sessionWorkspaces } = leavingNow.settled;
		const ids = new Set(all.map(({ id }) => id));
		return place(
			sidebarRows(
				pinnedWorkspaces,
				groups,
				sessionWorkspaces,
				laneOrder,
			).filter(({ id }) => ids.has(id)),
			groups,
		);
	}, [leavingNow, place, laneOrder, all]);
	return { placed, settled, leavingNow };
}
