import { useMemo } from "react";
import type {
	DashboardSidebarPinnedWorkspace,
	DashboardSidebarProject,
	DashboardSidebarProjectChild,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { useSidebarLaneOrderStore } from "renderer/stores/sidebar-lane-order";
import {
	cleanStage,
	isFoldedProject,
	isOwnStage,
	isUsualStage,
	isWholeProject,
	showsStage,
} from "../../utils/cleanChoices";
import {
	CLEAN_SESSIONS_ID,
	type CleanShownRows,
	cleanProjects,
	cleanRowIds,
	limitStages,
	shownRows,
	stageLists,
} from "../../utils/cleanRows";
import { type CleanLayout, useFleetSettings } from "../../utils/fleetSettings";
import { useOpenedFoldersStore } from "../../utils/openedFolders";
import { type FolderStage, orderFleetSidebar } from "../../utils/orderSidebar";
import {
	COUNTED_STAGES,
	type ProjectStageCounts,
	rowStageCounts,
} from "../../utils/stageCounts";

export interface CleanViewProject {
	/** With only the rows of the stages it shows. */
	project: DashboardSidebarProject;
	/** The ones on screen, with a "Show N more" where some are left out. */
	lists: CleanShownRows[];
	/** Every session it has, on screen or not. */
	counts: ProjectStageCounts;
	/** The counted stages with rows to show or fold, and whether they show. */
	switches: ReadonlyMap<FolderStage, boolean>;
	/** Whether it has a row to show while it's open. The open session's own doesn't count: it shows anyway. */
	hasRows: boolean;
	/** Whether it would without showing everything. */
	hasOwnRows: boolean;
	/** Whether those rows show. */
	isOpen: boolean;
	/** Whether it shows every session while it's open. */
	isWhole: boolean;
}

export interface CleanView {
	layout: CleanLayout;
	/** The projects listed under Priority, in the sidebar's order; none in One list. */
	listed: CleanViewProject[];
	/** Every project with a row on screen in By project, with those rows. */
	groups: DashboardSidebarProject[];
	/** The ones drawn in the lanes, top to bottom. */
	onScreen: DashboardSidebarProject[];
	/** Those projects' rows on screen. */
	shownIds: ReadonlySet<string>;
}

const DATE = new Date(0);
const NONE: DashboardSidebarProject[] = [];

/** What the sidebar lists in clean mode, or null while it's off. */
export function useCleanView({
	isEnabled,
	projects,
	pinnedWorkspaces,
	sessionChildren,
	openId,
	goneIds,
}: {
	isEnabled: boolean;
	projects: DashboardSidebarProject[];
	pinnedWorkspaces: DashboardSidebarPinnedWorkspace[];
	sessionChildren: DashboardSidebarProjectChild[];
	openId: string | null;
	/** The sessions on a gone Mac, held while the pointer is on the sidebar. */
	goneIds: ReadonlySet<string>;
}): CleanView | null {
	const isClean = useFleetSettings((state) => state.isClean) && isEnabled;
	const layout = useFleetSettings((state) => state.cleanLayout);
	const choices = useFleetSettings((state) => state.cleanChoices);
	const opened = useOpenedFoldersStore((state) => state.ids);
	const laneOrder = useSidebarLaneOrderStore((state) => state.order);

	const all = useMemo(() => {
		if (!isClean) return [];
		const sessions = orderFleetSidebar([
			{
				id: CLEAN_SESSIONS_ID,
				name: "Sessions",
				githubOwner: null,
				githubRepoName: null,
				iconUrl: null,
				color: null,
				createdAt: DATE,
				updatedAt: DATE,
				isCollapsed: false,
				groupId: null,
				children: sessionChildren,
			},
		]);
		const isSessionsFirst =
			laneOrder.indexOf("sessions") < laneOrder.indexOf("workspaces");
		return cleanProjects(
			isSessionsFirst ? [...sessions, ...projects] : [...projects, ...sessions],
			pinnedWorkspaces,
			goneIds,
		);
	}, [
		isClean,
		projects,
		pinnedWorkspaces,
		sessionChildren,
		laneOrder,
		goneIds,
	]);

	return useMemo(() => {
		if (!isClean) return null;
		const counted = choices.always.includes("later")
			? ([...COUNTED_STAGES, "later"] as const)
			: COUNTED_STAGES;
		const views = all.flatMap(({ project, filed, hasSessions }) => {
			const { id } = project;
			const isFolded = isFoldedProject(choices, id);
			const stages = stageLists(project);
			const hasRows = stages.some(({ stage }) =>
				showsStage(choices, id, cleanStage(stage)),
			);
			const shown = shownRows(
				project,
				(stage) => !isFolded && showsStage(choices, id, stage),
				openId,
			);
			if (!hasSessions && shown.children.length === 0) return [];
			return [
				{
					project: shown,
					lists: limitStages(
						shown,
						(stage) => isUsualStage(choices, stage),
						(id) => opened.includes(id),
						openId,
					),
					counts: rowStageCounts(filed, counted),
					switches: new Map(
						stages.flatMap(({ stage }) =>
							stage === null || stage === "pinned"
								? []
								: [[stage, showsStage(choices, id, stage)] as const],
						),
					),
					hasRows,
					hasOwnRows: stages.some(({ stage }) =>
						isOwnStage(choices, id, cleanStage(stage)),
					),
					isOpen: hasRows && !isFolded,
					isWhole: isWholeProject(choices, id),
				},
			];
		});
		const groups = views.flatMap(({ project }) =>
			project.children.length > 0 ? [project] : [],
		);
		const isList = layout === "list";
		return {
			layout,
			listed: isList ? [] : views,
			groups,
			onScreen: isList ? NONE : groups,
			shownIds: cleanRowIds(isList ? [] : views.flatMap(({ lists }) => lists)),
		};
	}, [isClean, layout, choices, all, openId, opened]);
}
