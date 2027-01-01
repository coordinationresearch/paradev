import type { DashboardSidebarPinnedWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { CLEAN_STAGES, type CleanStage, cleanStage } from "../cleanChoices";
import { limitRows } from "../cleanRows";
import { holdRows } from "../holdSidebar";
import type { FolderStage } from "../orderSidebar";
import { readName } from "../queue";

/** A session in One list, and the heading its row is under. */
export interface KindRow {
	id: string;
	kind: CleanStage;
	workspace: DashboardSidebarPinnedWorkspace;
}

export interface KindList {
	kind: CleanStage;
	rows: KindRow[];
}

/** `rows` under their headings, in the folders' order. A kind with no rows has no heading. */
export function byKind(rows: readonly KindRow[]): KindList[] {
	const lists = Map.groupBy(rows, ({ kind }) => kind);
	return CLEAN_STAGES.flatMap((kind) => {
		const rows = lists.get(kind);
		return rows ? [{ kind, rows }] : [];
	});
}

const flat = (lists: readonly KindList[]) => lists.flatMap(({ rows }) => rows);

/**
 * What One list has: the queue's rows and then the ones it has no place for, each
 * only at a stage the user shows, and the open session. Priority has the marked ones.
 */
export function kindRows(
	{
		all,
		rows,
		stageOf,
	}: {
		all: readonly DashboardSidebarPinnedWorkspace[];
		rows: readonly DashboardSidebarPinnedWorkspace[];
		stageOf: ReadonlyMap<string, FolderStage>;
	},
	isShown: (stage: FolderStage | null) => boolean,
	openId: string | null,
): KindRow[] {
	const queued = new Set(rows.map(({ id }) => id));
	const rest = all.filter(
		({ id, name }) => !queued.has(id) && readName(name).priority === null,
	);
	return flat(
		byKind(
			[...rows, ...rest].flatMap((workspace) => {
				const { id } = workspace;
				const stage = stageOf.get(id) ?? null;
				return isShown(stage) || id === openId
					? [{ id, kind: cleanStage(stage), workspace }]
					: [];
			}),
		),
	);
}

/** `next` as `held` shows it: each row the user can see keeps its heading and its place there. */
export function holdKinds(
	held: readonly KindRow[] | null,
	next: KindRow[],
): KindRow[] {
	if (!held) return next;
	const heldKinds = new Map(held.map(({ id, kind }) => [id, kind]));
	const heldLists = Map.groupBy(held, ({ kind }) => kind);
	return flat(
		byKind(
			next.map((row) => ({ ...row, kind: heldKinds.get(row.id) ?? row.kind })),
		).map(({ kind, rows }) => ({
			kind,
			rows: holdRows(heldLists.get(kind) ?? null, rows),
		})),
	);
}

/** Each kind's first rows, or all of one opened with "Show N more", and the open session. */
export const limitKinds = (
	rows: readonly KindRow[],
	isOpened: (kind: CleanStage) => boolean,
	openId: string | null,
): KindRow[] =>
	byKind(rows).flatMap(({ kind, rows }) =>
		limitRows(rows, isOpened(kind), openId),
	);

export const kindIds = (rows: readonly KindRow[]): Map<string, string[]> =>
	new Map(
		byKind(rows).map(({ kind, rows }) => [kind, rows.map(({ id }) => id)]),
	);
