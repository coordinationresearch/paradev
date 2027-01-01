import { useEffect } from "react";
import type {
	DashboardSidebarProject,
	DashboardSidebarProjectChild,
	DashboardSidebarSection,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { getProjectChildrenWorkspaces } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/projectChildren";
import { create } from "zustand";
import { hasOngoingWork } from "../ongoing";
import { FOLDER_ORDER, folderStage } from "../orderSidebar";
import type { CopySection } from "../rowPlaces";

/** The sections with a number of their own, as `data-fleet-section` names them. */
export type NumberedSection = CopySection | "sessions";

/**
 * What ⌘1 to ⌘9 open.
 * A section keeps its number while it has no rows, so
 * the projects' numbers don't move as Priority comes and goes.
 */
const NUMBERS: readonly (NumberedSection | "project")[] = [
	"priority",
	"recent",
	"queue",
	"project",
	"project",
	"project",
	"project",
	"project",
	"sessions",
];

/** ⌘4 to ⌘8. */
export const MAX_PROJECT_NUMBERS = NUMBERS.filter(
	(slot) => slot === "project",
).length;

/** Quick first, then the folders in the order drawn. */
const JUMP_ORDER = FOLDER_ORDER.filter((stage) => stage !== "pinned");

export interface ProjectTarget {
	projectId: string;
	/** Null for a row in no folder. */
	folderId: string | null;
	workspaceId: string;
}

type FolderChild = Extract<DashboardSidebarProjectChild, { type: "section" }>;

/**
 * The projects ⌘4 to ⌘8 open: the first five drawn with work in progress. Quiet
 * ones with a session take the numbers left over. Neither the open session nor
 * a busy agent counts, so the numbers hold as the user moves between projects.
 */
export function numberProjects(
	projects: readonly DashboardSidebarProject[],
	isDrawn: (project: DashboardSidebarProject) => boolean,
): DashboardSidebarProject[] {
	const open = projects.filter(
		(project) =>
			isDrawn(project) &&
			getProjectChildrenWorkspaces(project.children).length > 0,
	);
	const isOngoing = (project: DashboardSidebarProject) =>
		hasOngoingWork(project.children, () => false);
	return [
		...open.filter(isOngoing),
		...open.filter((project) => !isOngoing(project)),
	].slice(0, MAX_PROJECT_NUMBERS);
}

/** The section or project id each number opens; null for a section with no rows. */
export function numberIds(
	projects: readonly { id: string }[],
	hasRows: (section: NumberedSection) => boolean,
): (string | null)[] {
	const rest = projects.map(({ id }) => id);
	return NUMBERS.map((slot) => {
		if (slot === "project") return rest.shift() ?? null;
		return hasRows(slot) ? slot : null;
	});
}

/**
 * The session a number opens in a project or in Sessions: the first in Quick,
 * else in the next folder that has one, else its first row, with Pinned last. A
 * closed folder counts, since the jump opens it. Null when `canOpen` refuses
 * every session.
 */
export function pickNumberTarget(
	project: Pick<DashboardSidebarProject, "id" | "children">,
	canOpen: (workspaceId: string) => boolean,
): ProjectTarget | null {
	const folders = project.children
		.filter((child): child is FolderChild => child.type === "section")
		.map(({ section }) => section);
	const inFolder = (folder: DashboardSidebarSection): ProjectTarget | null => {
		const row = folder.workspaces.find(({ id }) => canOpen(id));
		return row
			? { projectId: project.id, folderId: folder.id, workspaceId: row.id }
			: null;
	};
	for (const stage of JUMP_ORDER) {
		for (const folder of folders) {
			if (folderStage(folder.name) !== stage) continue;
			const target = inFolder(folder);
			if (target) return target;
		}
	}
	const isPinnedFolder = (child: DashboardSidebarProjectChild) =>
		child.type === "section" && folderStage(child.section.name) === "pinned";
	const rest = [
		...project.children.filter((child) => !isPinnedFolder(child)),
		...project.children.filter(isPinnedFolder),
	];
	for (const child of rest) {
		if (child.type === "section") {
			const target = inFolder(child.section);
			if (target) return target;
		} else if (canOpen(child.workspace.id)) {
			return {
				projectId: project.id,
				folderId: null,
				workspaceId: child.workspace.id,
			};
		}
	}
	return null;
}

interface ProjectNumbersState {
	/** The numbered sections' and projects' ids, in order; null for a number that opens neither. */
	ids: readonly (string | null)[];
	setIds: (ids: readonly (string | null)[]) => void;
	/** The rows of each section above the lanes, in order, folded or not. */
	rows: Record<CopySection, readonly string[]>;
	setRows: (section: CopySection, ids: readonly string[]) => void;
}

const isSame = (
	left: readonly (string | null)[],
	right: readonly (string | null)[],
) => left.length === right.length && left.every((id, at) => id === right[at]);

/** What each number opens, for the numbers drawn on the rows. */
export const useProjectNumbersStore = create<ProjectNumbersState>()((set) => ({
	ids: [],
	rows: { priority: [], recent: [], queue: [] },
	setRows: (section, ids) =>
		set((state) =>
			isSame(state.rows[section], ids)
				? state
				: { rows: { ...state.rows, [section]: ids } },
		),
	setIds: (ids) => set((state) => (isSame(state.ids, ids) ? state : { ids })),
}));

/** Tells a section's number which rows it can open. */
export function useNumberedRows(
	section: CopySection,
	rows: readonly { id: string }[],
): void {
	const { setRows } = useProjectNumbersStore.getState();
	useEffect(() => {
		setRows(
			section,
			rows.map(({ id }) => id),
		);
	}, [section, rows, setRows]);
	useEffect(() => () => setRows(section, []), [section, setRows]);
}
