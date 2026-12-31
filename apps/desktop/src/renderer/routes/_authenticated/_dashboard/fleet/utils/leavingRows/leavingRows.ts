import type {
	DashboardSidebarPinnedWorkspace,
	DashboardSidebarProject,
	DashboardSidebarProjectChild,
	DashboardSidebarSection,
	DashboardSidebarWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { type FolderStage, folderStage } from "../orderSidebar";
import { readName } from "../queue";

/** How long a row stays in its old place after its stage changes. */
export const LINGER_MS = 5_000;

const PINNED = "pinned";
export const SESSIONS_LANE = "sessions";

/** Every session the sidebar lists. */
export interface SidebarRows {
	groups: DashboardSidebarProject[];
	pinnedWorkspaces: DashboardSidebarPinnedWorkspace[];
	sessionWorkspaces: DashboardSidebarWorkspace[];
	sessionChildren: DashboardSidebarProjectChild[];
}

/** Where a session's own row is, and what it says there. */
export interface RowSpot {
	workspace: DashboardSidebarWorkspace;
	/** `pinned`, `sessions` or its project's id. */
	lane: string;
	section: DashboardSidebarSection | null;
	/** The lane's children it is one of, or its folder is. */
	siblings: readonly DashboardSidebarProjectChild[];
	/** Its place, or its folder's, among the lane's children. */
	childIndex: number;
	/** Its place in its folder. */
	rowIndex: number;
	stage: FolderStage | null;
}

export interface Leaving {
	from: RowSpot;
	until: number;
}
export type LeavingRows = ReadonlyMap<string, Leaving>;
export const NOT_LEAVING: LeavingRows = new Map();

export function rowSpots(rows: SidebarRows): Map<string, RowSpot> {
	const spots = new Map<string, RowSpot>();
	const add = (
		workspace: DashboardSidebarWorkspace,
		place: Omit<RowSpot, "workspace" | "stage">,
	) => {
		const filed = place.section && folderStage(place.section.name);
		spots.set(workspace.id, {
			...place,
			workspace,
			stage:
				filed && filed !== "pinned" ? filed : readName(workspace.name).stage,
		});
	};
	const addChildren = (
		lane: string,
		children: readonly DashboardSidebarProjectChild[],
	) =>
		children.forEach((child, childIndex) => {
			if (child.type === "workspace") {
				add(child.workspace, {
					lane,
					section: null,
					siblings: children,
					childIndex,
					rowIndex: 0,
				});
				return;
			}
			const { section } = child;
			section.workspaces.forEach((workspace, rowIndex) => {
				add(workspace, {
					lane,
					section,
					siblings: children,
					childIndex,
					rowIndex,
				});
			});
		});
	for (const { id, children } of rows.groups) addChildren(id, children);
	addChildren(SESSIONS_LANE, rows.sessionChildren);
	rows.pinnedWorkspaces.forEach((workspace, childIndex) => {
		add(workspace, {
			lane: PINNED,
			section: null,
			siblings: [],
			childIndex,
			rowIndex: 0,
		});
	});
	return spots;
}

/**
 * The rows that stay in their old places for now. One starts when the stage of a
 * row on screen changes, and ends `lingerMs` later, or at once when the user moves or
 * marks it himself, or it comes back to its old stage. A second change in between
 * doesn't start the time again. `isPaused` keeps every one past its time.
 */
export function nextLeaving({
	leaving,
	before,
	after,
	now,
	lingerMs = LINGER_MS,
	isPaused,
	isOnScreen,
	isMovedByHand,
}: {
	leaving: LeavingRows;
	before: ReadonlyMap<string, RowSpot>;
	after: ReadonlyMap<string, RowSpot>;
	now: number;
	lingerMs?: number;
	isPaused: boolean;
	isOnScreen: (id: string) => boolean;
	isMovedByHand: (id: string) => boolean;
}): LeavingRows {
	const next = new Map<string, Leaving>();
	for (const [id, to] of after) {
		const old = before.get(id);
		const isNew = old !== undefined && old.stage !== to.stage && isOnScreen(id);
		const row =
			leaving.get(id) ??
			(isNew ? { from: old, until: now + lingerMs } : undefined);
		if (
			row &&
			(isPaused || now < row.until) &&
			row.from.stage !== to.stage &&
			row.from.lane === to.lane &&
			readName(row.from.workspace.name).priority ===
				readName(to.workspace.name).priority &&
			!isMovedByHand(id)
		)
			next.set(id, row);
	}
	if (next.size === 0) return NOT_LEAVING;
	const isSame =
		next.size === leaving.size &&
		[...next].every(([id, row]) => leaving.get(id) === row);
	return isSame ? leaving : next;
}

/** A session as it is now, with what the lists sort by as it was. */
function placedAs(
	now: DashboardSidebarWorkspace,
	{ name, lastActivityAt, updatedAt }: DashboardSidebarWorkspace,
): DashboardSidebarWorkspace {
	return { ...now, name, lastActivityAt, updatedAt };
}

interface Move {
	workspace: DashboardSidebarWorkspace;
	from: RowSpot;
}

const childKey = (child: DashboardSidebarProjectChild) =>
	child.type === "section" ? child.section.id : child.workspace.id;

/** The place right under the nearest of `above` that is still in `items`. */
function placeUnder<T>(
	items: readonly T[],
	above: readonly T[],
	keyOf: (item: T) => string,
): number {
	const keys = items.map(keyOf);
	const nearest = above.findLast((item) => keys.includes(keyOf(item)));
	return nearest === undefined ? 0 : keys.indexOf(keyOf(nearest)) + 1;
}

function keepInChildren(
	children: DashboardSidebarProjectChild[],
	moves: readonly Move[],
): DashboardSidebarProjectChild[] {
	const ids = new Set(moves.map(({ workspace }) => workspace.id));
	const kept = children.flatMap((child): DashboardSidebarProjectChild[] => {
		if (child.type === "workspace")
			return ids.has(child.workspace.id) ? [] : [child];
		const workspaces = child.section.workspaces.filter(
			({ id }) => !ids.has(id),
		);
		if (workspaces.length === child.section.workspaces.length) return [child];
		return workspaces.length > 0
			? [{ ...child, section: { ...child.section, workspaces } }]
			: [];
	});
	const inOrder = [...moves].sort(
		({ from: a }, { from: b }) =>
			a.childIndex - b.childIndex || a.rowIndex - b.rowIndex,
	);
	for (const { workspace, from } of inOrder) {
		const { section, siblings, childIndex, rowIndex } = from;
		const place = () =>
			placeUnder(kept, siblings.slice(0, childIndex), childKey);
		if (!section) {
			kept.splice(place(), 0, { type: "workspace", workspace });
			continue;
		}
		const at = kept.findIndex(
			(child) => child.type === "section" && child.section.id === section.id,
		);
		const folder = kept[at];
		if (folder?.type === "section")
			kept[at] = {
				...folder,
				section: {
					...folder.section,
					workspaces: folder.section.workspaces.toSpliced(
						placeUnder(
							folder.section.workspaces,
							section.workspaces.slice(0, rowIndex),
							({ id }) => id,
						),
						0,
						workspace,
					),
				},
			};
		else
			kept.splice(place(), 0, {
				type: "section",
				section: { ...section, workspaces: [workspace] },
			});
	}
	return kept;
}

/** `rows` with each leaving row back where it was. `spots` are the places in `rows`. */
export function keepPlaces(
	rows: SidebarRows,
	leaving: LeavingRows,
	spots: ReadonlyMap<string, RowSpot> = rowSpots(rows),
): SidebarRows {
	const moves = [...leaving].flatMap(([id, { from }]): Move[] => {
		const to = spots.get(id);
		return to
			? [{ from, workspace: placedAs(to.workspace, from.workspace) }]
			: [];
	});
	if (moves.length === 0) return rows;
	const lanes = Map.groupBy(moves, ({ from }) => from.lane);
	const placed = <T extends DashboardSidebarWorkspace>(workspace: T): T => {
		const from = leaving.get(workspace.id)?.from.workspace;
		return from ? { ...workspace, ...placedAs(workspace, from) } : workspace;
	};
	const sessions = lanes.get(SESSIONS_LANE);
	return {
		groups: rows.groups.map((project) => {
			const inProject = lanes.get(project.id);
			return inProject
				? { ...project, children: keepInChildren(project.children, inProject) }
				: project;
		}),
		pinnedWorkspaces: lanes.has(PINNED)
			? rows.pinnedWorkspaces.map(placed)
			: rows.pinnedWorkspaces,
		sessionWorkspaces: sessions
			? rows.sessionWorkspaces.map(placed)
			: rows.sessionWorkspaces,
		sessionChildren: sessions
			? keepInChildren(rows.sessionChildren, sessions)
			: rows.sessionChildren,
	};
}

/**
 * A list's rows, with each leaving one that `shows` hides until it settles
 * already in its new place: it has no old one on screen to wait in. `arrived`
 * names them, for a list with a limit to show on top of its own.
 */
export function withArrivals<T extends { id: string }>(
	rows: readonly T[],
	settled: readonly T[],
	leaving: ReadonlyMap<string, unknown>,
	shows: (rows: readonly T[]) => readonly T[],
): { rows: T[]; arrived: ReadonlySet<string> } {
	const shown = new Set(shows(rows).map(({ id }) => id));
	const arrivals = new Set(
		shows(settled)
			.map(({ id }) => id)
			.filter((id) => leaving.has(id) && !shown.has(id)),
	);
	const out = rows.filter(({ id }) => !arrivals.has(id));
	let after = -1;
	for (const row of settled) {
		if (arrivals.has(row.id)) out.splice(++after, 0, row);
		else if (!leaving.has(row.id)) {
			const at = out.findIndex(({ id }) => id === row.id);
			if (at >= 0) after = at;
		}
	}
	return { rows: out, arrived: arrivals };
}

/** The rows that `shows` keeps, and every one that arrived. */
export function showArrivals<T extends { id: string }>(
	rows: readonly T[],
	arrived: ReadonlySet<string>,
	shows: (rows: readonly T[]) => readonly T[],
): T[] {
	const shown = new Set(shows(rows.filter(({ id }) => !arrived.has(id))));
	return rows.filter((row) => shown.has(row) || arrived.has(row.id));
}

/** Lists of row ids, each a list a row can move within or out of. */
type Lists = ReadonlyMap<string, readonly string[]>;

/**
 * The lanes' lists. A project in clean mode is one list, since no heading
 * parts its stages, and otherwise each folder is a list.
 */
export function lanePlaces(
	projects: readonly Pick<DashboardSidebarProject, "id" | "children">[],
	isClean: boolean,
): Map<string, string[]> {
	const lists = new Map<string, string[]>();
	const add = (key: string, ids: string[]) =>
		lists.set(key, [...(lists.get(key) ?? []), ...ids]);
	for (const { id, children } of projects)
		for (const child of children)
			if (child.type === "workspace") add(id, [child.workspace.id]);
			else
				add(
					isClean ? id : `${id}/${child.section.id}`,
					child.section.workspaces.map((workspace) => workspace.id),
				);
	return lists;
}

/** Which of `ids` go to another place once `shown` becomes `next`. One no list shows doesn't. */
export function movedRows(
	ids: Iterable<string>,
	shown: Lists,
	next: Lists,
): Set<string> {
	const moved = new Set<string>();
	for (const id of ids) {
		const [key, from] = [...shown].find(([, rows]) => rows.includes(id)) ?? [];
		if (key === undefined || !from) continue;
		const to = next.get(key) ?? [];
		const above = (rows: readonly string[], others: readonly string[]) =>
			rows.slice(0, rows.indexOf(id)).filter((row) => others.includes(row));
		const before = above(from, to);
		const after = new Set(above(to, from));
		if (
			!to.includes(id) ||
			before.length !== after.size ||
			before.some((row) => !after.has(row))
		)
			moved.add(id);
	}
	return moved;
}
