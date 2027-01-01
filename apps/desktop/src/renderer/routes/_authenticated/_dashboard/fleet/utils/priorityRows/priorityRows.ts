import type {
	DashboardSidebarPinnedWorkspace,
	DashboardSidebarProject,
	DashboardSidebarWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import type { SidebarLaneKey } from "renderer/stores/sidebar-lane-order";
import { type CleanStage, cleanStage } from "../cleanChoices";
import { goneLast, idsOnGoneMacs } from "../goneMacs";
import {
	FOLDER_ORDER,
	type FolderStage,
	folderStage,
	orderRows,
} from "../orderSidebar";
import { asksUser, readName } from "../queue";
import { FLEET_FOLDER_LIMIT } from "../sidebarLayout";

export interface PriorityRow extends DashboardSidebarPinnedWorkspace {
	stage: FolderStage | null;
}

/** Each filed row's stage folder, by row; 📌 pinned is no stage. */
export function filedStages(
	projects: readonly DashboardSidebarProject[],
): Map<string, FolderStage> {
	const stages = new Map<string, FolderStage>();
	for (const { children } of projects)
		for (const child of children) {
			if (child.type !== "section") continue;
			const stage = folderStage(child.section.name);
			if (stage === null || stage === "pinned") continue;
			for (const { id } of child.section.workspaces) stages.set(id, stage);
		}
	return stages;
}

/** The sessions filed in a folder whose sessions wait on the user. */
export function filedAsking(
	projects: readonly DashboardSidebarProject[],
): Set<string> {
	return askingRows(
		[...filedStages(projects)].map(([id, stage]) => ({ id, stage })),
	);
}

/** The rows whose stage waits on the user. */
export function askingRows(
	rows: readonly Pick<PriorityRow, "id" | "stage">[],
): Set<string> {
	return new Set(
		rows.flatMap(({ id, stage }) =>
			stage !== null && asksUser(stage) ? id : [],
		),
	);
}

/**
 * The rows Priority shows while its running and scheduled ones are folded away. One in
 * `keep` stays, so a row that starts running doesn't leave from under the pointer,
 * and so does the open session's.
 */
export function foldRunning<T extends Pick<PriorityRow, "id" | "stage">>(
	rows: readonly T[],
	keep: readonly { id: string }[] = [],
	openId?: string,
): T[] {
	const kept = new Set(keep.map(({ id }) => id));
	return rows.filter(
		({ id, stage }) =>
			(stage !== "running" && stage !== "scheduled") ||
			id === openId ||
			kept.has(id),
	);
}

/**
 * The rows Priority shows until the user opens it: the first ten,
 * without the running ones when `foldsRunning`. A stage in `opened` has its own
 * ten, so it is never behind the others. One in `keep` and the open session's
 * stay.
 */
export function foldPriority<T extends Pick<PriorityRow, "id" | "stage">>(
	rows: readonly T[],
	foldsRunning: boolean,
	keep: readonly { id: string }[] = [],
	openId?: string,
	opened: readonly CleanStage[] = [],
): T[] {
	const kept = new Set(keep.map(({ id }) => id));
	const listed = foldsRunning ? foldRunning(rows, keep, openId) : rows;
	const counts = new Map<FolderStage | "usual" | null, number>();
	return listed.filter(({ id, stage }) => {
		const group = opened.includes(cleanStage(stage)) ? stage : "usual";
		const at = counts.get(group) ?? 0;
		counts.set(group, at + 1);
		return at < FLEET_FOLDER_LIMIT || id === openId || kept.has(id);
	});
}

/** Every session in the sidebar with its project, once each, in the lanes' order. */
export function sidebarRows(
	pinned: readonly DashboardSidebarPinnedWorkspace[],
	projects: readonly DashboardSidebarProject[],
	sessions: readonly DashboardSidebarWorkspace[],
	laneOrder: readonly SidebarLaneKey[],
): DashboardSidebarPinnedWorkspace[] {
	const lanes: Record<
		SidebarLaneKey,
		readonly DashboardSidebarPinnedWorkspace[]
	> = {
		pinned,
		workspaces: projects.flatMap((project) =>
			project.children.flatMap((child) =>
				(child.type === "section"
					? child.section.workspaces
					: [child.workspace]
				).map((workspace) => ({
					...workspace,
					projectName: project.name,
					projectIconUrl: project.iconUrl,
				})),
			),
		),
		sessions: sessions.map((workspace) => ({
			...workspace,
			projectName: null,
			projectIconUrl: null,
		})),
	};
	const rows = new Map<string, DashboardSidebarPinnedWorkspace>();
	for (const row of laneOrder.flatMap((lane) => lanes[lane]))
		if (!rows.has(row.id)) rows.set(row.id, row);
	return [...rows.values()];
}

/**
 * The sessions marked 🚨 urgent, then those marked ⭐ important, each once. Inside a
 * mark they go by stage in `FOLDER_ORDER`, and inside a stage as that stage's
 * folder sorts them. Ties keep the sidebar's order. A row's
 * stage is its folder's in any lane, else the one its name starts with. `folders`
 * are the projects before the hold and the search, which can hide a folder.
 * A gone Mac's sessions go last, whatever their mark.
 */
export function priorityRows(
	pinned: readonly DashboardSidebarPinnedWorkspace[],
	projects: readonly DashboardSidebarProject[],
	sessions: readonly DashboardSidebarWorkspace[],
	laneOrder: readonly SidebarLaneKey[],
	folders: readonly DashboardSidebarProject[] = projects,
	now: number = Date.now(),
	gone: ReadonlySet<string> = new Set(),
): PriorityRow[] {
	const filed = filedStages(folders);
	const rows = sidebarRows(pinned, projects, sessions, laneOrder).map(
		(row): PriorityRow => ({
			...row,
			stage: filed.get(row.id) ?? readName(row.name).stage,
		}),
	);

	const marked = (priority: "urgent" | "high") => {
		const mine = rows.filter((row) => readName(row.name).priority === priority);
		return [
			...FOLDER_ORDER.flatMap((stage) =>
				orderRows(
					stage,
					mine.filter((row) => row.stage === stage),
					now,
				),
			),
			...mine.filter((row) => row.stage === null),
		];
	};
	return goneLast(
		[...marked("urgent"), ...marked("high")],
		idsOnGoneMacs(rows, gone),
	);
}
