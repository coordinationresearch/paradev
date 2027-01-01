import { useMemo } from "react";
import { useSwitcherGroups } from "renderer/commandPalette/ui/WorkspaceList/hooks/useSwitcherGroups";
import type { SwitcherRow } from "renderer/commandPalette/ui/WorkspaceList/utils/bucketWorkspaces";
import { useRecentlyViewed } from "renderer/routes/_authenticated/_dashboard/components/NavigationControls/components/HistoryDropdown/hooks/useRecentlyViewed";
import type { AccessibleV2Workspace } from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces";
import { useGridSlotsStore } from "../../utils/gridSlots";
import { useGridSwapStore } from "../../utils/gridSwap";
import {
	JUST_IN_ROWS,
	justIn,
	searchSections,
} from "../../utils/searchSections";
import type { FleetMessageHits } from "../useFleetMessageHits";

/** Every screen the app's history keeps. */
const HISTORY = 100;
const NOWHERE: ReadonlySet<string> = new Set();

export interface FleetSearchSectionRows {
	id: string;
	heading: string;
	rows: SwitcherRow<AccessibleV2Workspace>[];
	detail: "none" | "project" | "full";
}

export interface FleetSearch {
	/** The typed words, without a leading "#". */
	text: string;
	/** Sessions found by name, or before the user types, the ones the user was just in. */
	named: FleetSearchSectionRows[];
	/** Sessions found by anything else, which come after the commands. */
	rest: FleetSearchSectionRows[];
	first: string | undefined;
	firstNamed: string | undefined;
	/** The best name's score, to set against the commands'. */
	best: number;
	hidden: number;
	/** There is no session to go to, or to bring up in the grid. */
	isEmpty: boolean;
	/** The query started with "#": it is about sessions, not commands. */
	sessionsOnly: boolean;
	messages: FleetMessageHits;
}

/** What ⌘K lists of the user's sessions. */
export function useFleetSearch(query: string, enabled: boolean): FleetSearch {
	const {
		groups,
		query: { text, scope },
		messages,
	} = useSwitcherGroups(query, enabled);
	const entries = useRecentlyViewed(HISTORY);
	const viewed = useMemo(
		() =>
			entries.flatMap(({ type, entityId }) =>
				type === "workspace" ? [entityId] : [],
			),
		[entries],
	);
	const isSwapping = useGridSwapStore((state) => state.isOn);
	const shown = useGridSwapStore((state) => state.shown);
	const mainTile = useGridSlotsStore((state) => state.slots[0] ?? null);

	return useMemo(() => {
		const sessionsOnly = enabled && scope === "all";
		const all = enabled ? groups.flatMap((group) => group.rows) : [];
		const onScreen = isSwapping ? shown : NOWHERE;
		const named: FleetSearchSectionRows[] = [];
		const rest: FleetSearchSectionRows[] = [];
		let best = 0;
		let hidden = 0;
		if (text && enabled) {
			const here = all.find(({ workspace, isCurrent }) =>
				isSwapping ? workspace.id === mainTile : isCurrent,
			)?.workspace;
			const found = searchSections(
				groups,
				text,
				messages.byWorkspace,
				viewed,
				here?.projectId ?? null,
			);
			({ best, hidden } = found);
			const hereName = here?.projectName ?? "This project";
			named.push(
				{ id: "here", heading: hereName, rows: found.here, detail: "none" },
				{
					id: "elsewhere",
					heading: found.here.length > 0 ? "Everywhere else" : "Sessions",
					rows: found.elsewhere,
					detail: "project",
				},
			);
			rest.push(
				{
					id: "detail",
					heading: "Found by project, branch, or pull request",
					rows: found.byDetail,
					detail: "full",
				},
				{
					id: "said",
					heading: "Said in messages",
					rows: found.said,
					detail: "project",
				},
			);
		} else if (sessionsOnly) {
			const offScreen = groups.map((group) => ({
				...group,
				rows: group.rows.filter(
					(row) => !row.isCurrent && !onScreen.has(row.workspace.id),
				),
			}));
			const found = searchSections(offScreen, "", new Map(), viewed, null);
			hidden = found.hidden;
			named.push({
				id: "all",
				heading: "All sessions",
				rows: found.elsewhere,
				detail: "full",
			});
		} else if (enabled) {
			const recent = justIn(groups, viewed, onScreen);
			named.push(
				recent.length > 0
					? {
							id: "recent",
							heading: "You were just in",
							rows: recent,
							detail: "project",
						}
					: {
							id: "recent",
							heading: "Sessions",
							rows: all
								.filter(
									(row) => !row.isCurrent && !onScreen.has(row.workspace.id),
								)
								.slice(0, JUST_IN_ROWS),
							detail: "project",
						},
			);
		}
		const firstOf = (sections: FleetSearchSectionRows[]) =>
			sections.find(({ rows }) => rows.length > 0)?.rows[0]?.workspace.id;
		const firstNamed = firstOf(named);
		const first = firstNamed ?? firstOf(rest);
		return {
			text,
			named,
			rest,
			firstNamed,
			first,
			isEmpty: first === undefined && !isSwapping,
			best,
			hidden,
			sessionsOnly,
			messages,
		};
	}, [
		enabled,
		groups,
		text,
		scope,
		messages,
		viewed,
		isSwapping,
		shown,
		mainTile,
	]);
}
