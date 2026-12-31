import type {
	DashboardSidebarPinnedWorkspace,
	DashboardSidebarProject,
	DashboardSidebarProjectChild,
	DashboardSidebarWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { getProjectChildrenWorkspaces } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/projectChildren";
import { type CleanStage, cleanStage } from "../cleanChoices";
import {
	FOLDER_ORDER,
	type FolderStage,
	folderName,
	folderStage,
} from "../orderSidebar";
import { filedStages } from "../priorityRows";
import { asksUser, readName } from "../queue";
import { FLEET_FOLDER_LIMIT } from "../sidebarLayout";

/** The project clean mode lists the sessions of no project under. */
export const CLEAN_SESSIONS_ID = "fleet-clean-sessions";

type StageRows = Map<FolderStage | null, DashboardSidebarWorkspace[]>;

const addRow = (
	rows: StageRows,
	stage: FolderStage | null,
	workspace: DashboardSidebarWorkspace,
) => rows.set(stage, [...(rows.get(stage) ?? []), workspace]);

/** `project` with only `rows`, in a folder for each stage. */
function withStages(
	project: DashboardSidebarProject,
	rows: StageRows,
): DashboardSidebarProject {
	const children: DashboardSidebarProjectChild[] = FOLDER_ORDER.flatMap(
		(stage, tabOrder) => {
			const workspaces = rows.get(stage);
			return workspaces
				? {
						type: "section" as const,
						section: {
							id: `${project.id}:${stage}`,
							projectId: project.id,
							name: folderName(stage),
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
	for (const workspace of rows.get(null) ?? [])
		children.push({ type: "workspace", workspace });
	return { ...project, isCollapsed: false, groupId: null, children };
}

/** A project clean mode lists. */
export interface CleanProject {
	/** With every session it can show, in a folder for each stage. */
	project: DashboardSidebarProject;
	/** Every session's stage, for its header. */
	filed: { name: string; stage: FolderStage | null }[];
	/** False for one with nothing but plain checkouts such as main. */
	hasSessions: boolean;
}

const noProject = (
	workspace: DashboardSidebarPinnedWorkspace,
): DashboardSidebarProject => ({
	id: workspace.projectId ?? CLEAN_SESSIONS_ID,
	name: workspace.projectName ?? "Sessions",
	githubOwner: null,
	githubRepoName: null,
	iconUrl: workspace.projectIconUrl,
	color: null,
	createdAt: workspace.createdAt,
	updatedAt: workspace.updatedAt,
	isCollapsed: false,
	groupId: null,
	children: [],
});

/**
 * Every project with its sessions by stage. A session marked 🚨 or ⭐ that waits
 * on the user is counted and only listed in Priority. A session with no folder, or
 * in Pinned, goes by the stage in its name. Rows keep the order of `projects`,
 * so they hold still when those do. One pinned from a project the sidebar
 * doesn't list has that project at the end.
 */
export function cleanProjects(
	projects: readonly DashboardSidebarProject[],
	pinned: readonly DashboardSidebarPinnedWorkspace[],
): CleanProject[] {
	const seen = new Set<string>();
	const stages = filedStages(projects);
	const entries = new Map(
		projects.map((project) => [
			project.id,
			{ project, rows: [] as DashboardSidebarWorkspace[] },
		]),
	);
	const add = (projectId: string, workspace: DashboardSidebarWorkspace) => {
		if (seen.has(workspace.id)) return;
		seen.add(workspace.id);
		entries.get(projectId)?.rows.push(workspace);
	};
	for (const { id, children } of projects)
		for (const workspace of getProjectChildrenWorkspaces(children))
			add(id, workspace);
	for (const workspace of pinned) {
		const project = noProject(workspace);
		if (!entries.has(project.id))
			entries.set(project.id, { project, rows: [] });
		add(project.id, workspace);
	}
	return [...entries.values()].flatMap(({ project, rows }) => {
		if (rows.length === 0) return [];
		const folders: StageRows = new Map();
		const filed = rows.map((workspace) => {
			const { priority, stage: named } = readName(workspace.name);
			const stage = stages.get(workspace.id) ?? named;
			if (priority === null || stage === null || !asksUser(stage))
				addRow(folders, stage, workspace);
			return { name: workspace.name, stage };
		});
		return [
			{
				project: withStages(project, folders),
				filed,
				hasSessions: rows.some(
					({ type }, at) => type !== "local" || filed[at]?.stage !== null,
				),
			},
		];
	});
}

/**
 * `project` with only the rows on screen: the stages it shows, and the open
 * session whatever its stage, unless Priority has it.
 */
export function shownRows(
	project: DashboardSidebarProject,
	isShown: (stage: CleanStage) => boolean,
	openId: string | null,
): DashboardSidebarProject {
	const isKept = ({ id, name }: DashboardSidebarWorkspace) =>
		id === openId && readName(name).priority === null;
	return {
		...project,
		children: project.children.flatMap(
			(child): DashboardSidebarProjectChild[] => {
				if (child.type === "workspace")
					return isShown("none") || isKept(child.workspace) ? [child] : [];
				const { section } = child;
				if (isShown(cleanStage(folderStage(section.name)))) return [child];
				const workspaces = section.workspaces.filter(isKept);
				return workspaces.length > 0
					? [{ ...child, section: { ...section, workspaces } }]
					: [];
			},
		),
	};
}

export interface CleanStageRows {
	/** Its key among the lists opened with "Show N more". */
	id: string;
	stage: FolderStage | null;
	rows: DashboardSidebarWorkspace[];
}

/** A project's rows, one list for each stage. */
export function stageLists({
	id,
	children,
}: Pick<DashboardSidebarProject, "id" | "children">): CleanStageRows[] {
	const lists = children.flatMap((child): CleanStageRows[] =>
		child.type === "section"
			? [
					{
						id: child.section.id,
						stage: folderStage(child.section.name),
						rows: child.section.workspaces,
					},
				]
			: [],
	);
	const loose = children.flatMap((child) =>
		child.type === "workspace" ? [child.workspace] : [],
	);
	return loose.length > 0
		? [...lists, { id: `${id}:none`, stage: null, rows: loose }]
		: lists;
}

/** The first rows, and the open session's row wherever it is. */
export function limitRows<T extends { id: string }>(
	rows: readonly T[],
	isOpened: boolean,
	openId: string | null,
	limit = FLEET_FOLDER_LIMIT,
): T[] {
	return rows.filter((row, at) => isOpened || at < limit || row.id === openId);
}

/** The line under a list of `total` rows with `shown` on screen; null when the `least` it can show is all of them. */
export function showMoreLabel(
	total: number,
	shown: number,
	least = Math.min(total, FLEET_FOLDER_LIMIT),
): string | null {
	if (shown < total) return `Show ${total - shown} more`;
	return total > least ? "Show less" : null;
}

export interface CleanShownRows {
	id: string;
	rows: DashboardSidebarWorkspace[];
	/** The line under them, and its key among the lists opened with "Show N more". */
	more: { id: string; label: string } | null;
}

/**
 * A project's rows on screen. The stages every project shows share its first
 * ten and one "Show N more". A stage the user opened with its count
 * has its own, so it is never behind the others.
 */
export function limitStages(
	project: Pick<DashboardSidebarProject, "id" | "children">,
	isUsual: (stage: CleanStage) => boolean,
	isOpened: (id: string) => boolean,
	openId: string | null,
): CleanShownRows[] {
	const limited = (id: string, rows: DashboardSidebarWorkspace[]) => {
		const shown = limitRows(rows, isOpened(id), openId);
		const least = limitRows(rows, false, openId).length;
		const label = showMoreLabel(rows.length, shown.length, least);
		return { id, rows: shown, more: label === null ? null : { id, label } };
	};
	const lists = stageLists(project);
	const usual = lists.filter(({ stage }) => isUsual(cleanStage(stage)));
	const first = limited(
		`${project.id}:usual`,
		usual.flatMap(({ rows }) => rows),
	);
	const firstIds = new Set(first.rows.map(({ id }) => id));
	return lists.map((list) =>
		usual.includes(list)
			? {
					id: list.id,
					rows: list.rows.filter(({ id }) => firstIds.has(id)),
					more: list === usual.at(-1) ? first.more : null,
				}
			: limited(list.id, list.rows),
	);
}

/** Those rows, for ⌘↑ and ⌘↓. */
export const cleanRowIds = (lists: readonly CleanShownRows[]): Set<string> =>
	new Set(
		lists
			.flatMap(({ rows }) => rows)
			.filter(({ pendingTransaction }) => pendingTransaction?.type !== "insert")
			.map(({ id }) => id),
	);
