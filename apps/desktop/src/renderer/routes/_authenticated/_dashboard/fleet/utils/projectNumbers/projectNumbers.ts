import type {
	DashboardSidebarProject,
	DashboardSidebarProjectChild,
	DashboardSidebarSection,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { getProjectChildrenWorkspaces } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/projectChildren";
import { create } from "zustand";
import { hasOngoingWork } from "../ongoing";
import { FOLDER_ORDER, folderStage } from "../orderSidebar";

/** ⌘1 to ⌘9. */
export const MAX_PROJECT_NUMBERS = 9;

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
 * The projects ⌘1 to ⌘9 open: the first nine drawn with work in progress. Quiet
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

/**
 * The session a project's number opens: the first in Quick, else in the next
 * folder that has one, else its first row, with Pinned last. A closed folder
 * counts, since the jump opens it. Null when `canOpen` refuses every session.
 */
export function pickNumberTarget(
	project: DashboardSidebarProject,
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
	/** The numbered projects' ids, in order; null for a number in other use. */
	ids: readonly (string | null)[];
	setIds: (ids: readonly (string | null)[]) => void;
}

/** Which project each number opens, for the numbers drawn on the project rows. */
export const useProjectNumbersStore = create<ProjectNumbersState>()((set) => ({
	ids: [],
	setIds: (ids) =>
		set((state) =>
			state.ids.length === ids.length &&
			state.ids.every((id, at) => id === ids[at])
				? state
				: { ids },
		),
}));
