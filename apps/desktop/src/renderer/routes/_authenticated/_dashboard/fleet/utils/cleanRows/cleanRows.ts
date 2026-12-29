import type {
	DashboardSidebarPinnedWorkspace,
	DashboardSidebarProject,
	DashboardSidebarProjectChild,
	DashboardSidebarWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { getProjectChildrenWorkspaces } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/projectChildren";
import {
	FOLDER_ICON,
	FOLDER_ORDER,
	type FolderStage,
	folderStage,
} from "../orderSidebar";
import { asksUser, readName } from "../queue";
import { FLEET_FOLDER_LIMIT } from "../sidebarLayout";

/** The project clean mode lists the sessions of no project under. */
export const CLEAN_SESSIONS_ID = "fleet-clean-sessions";

/** How many of a project's sessions wait on the user. */
export function cleanWaiting(
	project: Pick<DashboardSidebarProject, "children">,
): number {
	return project.children.reduce((sum, child) => {
		if (child.type !== "section") return sum;
		const stage = folderStage(child.section.name);
		return stage !== null && asksUser(stage)
			? sum + child.section.workspaces.length
			: sum;
	}, 0);
}

/**
 * The projects clean mode lists: each with only its Quick, Grill and Review
 * folders, and gone without a session in them. A session marked 🚨 or ⭐ is only
 * in Priority. The open session stays whatever its stage.
 * A session with no folder, or in Pinned, goes by the stage in its name.
 * Rows keep the order of `projects`, so they hold still when those do.
 */
export function cleanGroups(
	projects: readonly DashboardSidebarProject[],
	pinned: readonly DashboardSidebarWorkspace[],
	openId: string | null,
): DashboardSidebarProject[] {
	const seen = new Set<string>();
	return projects.flatMap((project) => {
		const folders = new Map<FolderStage | null, DashboardSidebarWorkspace[]>();
		const file = (
			workspace: DashboardSidebarWorkspace,
			folder: FolderStage | null,
		) => {
			if (seen.has(workspace.id)) return;
			const name = readName(workspace.name);
			const stage =
				folder === null || folder === "pinned" ? name.stage : folder;
			const isAsking = stage !== null && asksUser(stage);
			if (name.priority !== null || (!isAsking && workspace.id !== openId))
				return;
			seen.add(workspace.id);
			folders.set(stage, [...(folders.get(stage) ?? []), workspace]);
		};
		for (const child of project.children) {
			if (child.type === "workspace") file(child.workspace, null);
			else
				for (const workspace of child.section.workspaces)
					file(workspace, folderStage(child.section.name));
		}
		for (const workspace of pinned)
			if ((workspace.projectId ?? CLEAN_SESSIONS_ID) === project.id)
				file(workspace, null);
		if (folders.size === 0) return [];
		const children: DashboardSidebarProjectChild[] = FOLDER_ORDER.flatMap(
			(stage, tabOrder) => {
				const workspaces = folders.get(stage);
				return workspaces
					? {
							type: "section" as const,
							section: {
								id: `${project.id}:${stage}`,
								projectId: project.id,
								name: `${FOLDER_ICON[stage]} ${stage}`,
								createdAt: project.createdAt,
								isCollapsed: false,
								tabOrder,
								color: null,
								workspaces,
							},
						}
					: [];
			},
		);
		for (const workspace of folders.get(null) ?? [])
			children.push({ type: "workspace", workspace });
		return { ...project, isCollapsed: false, groupId: null, children };
	});
}

/** The first `limit` rows, and the open session's row wherever it is. */
export function limitRows<T extends { id: string }>(
	rows: readonly T[],
	isOpened: boolean,
	openId: string | null,
	limit = FLEET_FOLDER_LIMIT,
): T[] {
	return rows.filter((row, at) => isOpened || at < limit || row.id === openId);
}

/** The line under a list of `total` rows with `shown` on screen; null when they all fit. */
export function showMoreLabel(
	total: number,
	shown: number,
	limit = FLEET_FOLDER_LIMIT,
): string | null {
	if (shown < total) return `Show ${total - shown} more`;
	return total > limit ? "Show less" : null;
}

/**
 * The rows on screen when clean mode lists `projects`, for ⌘↑ and ⌘↓. `isWhole`
 * says whether a list is opened past its first rows, by the ID of its folder,
 * or of its project when `isFlat`.
 */
export function cleanRowIds(
	projects: readonly DashboardSidebarProject[],
	{
		isFlat,
		openId,
		isWhole,
		isFolded,
	}: {
		isFlat: boolean;
		openId: string | null;
		isWhole: (id: string) => boolean;
		isFolded: (stage: FolderStage | null) => boolean;
	},
): Set<string> {
	const lists = projects.flatMap((project) =>
		isFlat
			? [
					limitRows(
						getProjectChildrenWorkspaces(project.children),
						isWhole(project.id),
						openId,
					),
				]
			: project.children.map((child) => {
					if (child.type === "workspace") return [child.workspace];
					const { id, name, workspaces } = child.section;
					return isFolded(folderStage(name))
						? []
						: limitRows(workspaces, isWhole(id), openId);
				}),
	);
	return new Set(
		lists
			.flat()
			.filter(({ pendingTransaction }) => pendingTransaction?.type !== "insert")
			.map(({ id }) => id),
	);
}

/** What Next lists: Queue's rows that wait on the user, and the open session unless Priority has it. */
export function nextRows(
	queued: readonly DashboardSidebarPinnedWorkspace[],
	asking: ReadonlySet<string>,
	all: readonly DashboardSidebarPinnedWorkspace[],
	openId: string | null,
): DashboardSidebarPinnedWorkspace[] {
	const rows = queued.filter(({ id }) => asking.has(id) || id === openId);
	if (openId === null || rows.some(({ id }) => id === openId)) return rows;
	const open = all.find(({ id }) => id === openId);
	return open && readName(open.name).priority === null ? [...rows, open] : rows;
}
