import { useMemo } from "react";
import type {
	DashboardSidebarProject,
	DashboardSidebarProjectChild,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { lanePlaces, movedRows, SESSIONS_LANE } from "../../utils/leavingRows";
import type { LeavingNow } from "../../utils/leavingRowsContext";
import { type CleanView, useCleanView } from "../useCleanView";

const NO_GROUPS: DashboardSidebarProject[] = [];
const NO_IDS: ReadonlySet<string> = new Set();

/** The rows about to go to another place in the lanes. */
export function useLeavingLanes({
	leavingNow,
	shown,
	sessions,
	sort,
	cleanView,
	openId,
	goneIds,
}: {
	leavingNow: LeavingNow | null;
	/** The projects as the lanes show them now. */
	shown: DashboardSidebarProject[];
	/** The Sessions lane as it is now. */
	sessions: DashboardSidebarProjectChild[];
	/** How the lanes order each project's rows. */
	sort: (projects: DashboardSidebarProject[]) => DashboardSidebarProject[];
	cleanView: CleanView | null;
	openId: string | null;
	goneIds: ReadonlySet<string>;
}): ReadonlySet<string> {
	const settled = leavingNow?.settled;
	const groups = useMemo(
		() => (settled ? sort(settled.groups) : NO_GROUPS),
		[settled, sort],
	);
	const settledView = useCleanView({
		isEnabled: settled !== undefined && cleanView !== null,
		projects: groups,
		pinnedWorkspaces: settled?.pinnedWorkspaces ?? [],
		sessionChildren: settled?.sessionChildren ?? [],
		openId,
		goneIds,
	});
	return useMemo(() => {
		if (!leavingNow) return NO_IDS;
		const isClean = cleanView !== null;
		const lanes = (
			projects: DashboardSidebarProject[],
			children: DashboardSidebarProjectChild[],
		) => [...projects, { id: SESSIONS_LANE, children }];
		return movedRows(
			leavingNow.spots.keys(),
			lanePlaces(cleanView?.onScreen ?? lanes(shown, sessions), isClean),
			lanePlaces(
				settledView?.onScreen ??
					lanes(groups, leavingNow.settled.sessionChildren),
				isClean,
			),
		);
	}, [leavingNow, shown, sessions, cleanView, settledView, groups]);
}
