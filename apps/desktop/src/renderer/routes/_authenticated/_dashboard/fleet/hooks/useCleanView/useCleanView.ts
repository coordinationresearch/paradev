import { useMemo } from "react";
import type {
	DashboardSidebarPinnedWorkspace,
	DashboardSidebarProject,
	DashboardSidebarProjectChild,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { useSidebarLaneOrderStore } from "renderer/stores/sidebar-lane-order";
import { isWholeProject, showsStage } from "../../utils/cleanChoices";
import {
	CLEAN_SESSIONS_ID,
	cleanProjects,
	cleanRowIds,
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
	/** With only its rows on screen. */
	project: DashboardSidebarProject;
	/** Every session it has, on screen or not. */
	counts: ProjectStageCounts;
	/** The counted stages with rows to show or fold, and whether they show. */
	switches: ReadonlyMap<FolderStage, boolean>;
	/** Whether every session shows. */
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
}: {
	isEnabled: boolean;
	projects: DashboardSidebarProject[];
	pinnedWorkspaces: DashboardSidebarPinnedWorkspace[];
	sessionChildren: DashboardSidebarProjectChild[];
	openId: string | null;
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
		);
	}, [isClean, projects, pinnedWorkspaces, sessionChildren, laneOrder]);

	return useMemo(() => {
		if (!isClean) return null;
		const counted = choices.always.includes("later")
			? ([...COUNTED_STAGES, "later"] as const)
			: COUNTED_STAGES;
		const views = all.flatMap(({ project, filed, hasSessions }) => {
			const { id } = project;
			const shown = shownRows(
				project,
				(stage) => showsStage(choices, id, stage),
				openId,
			);
			if (!hasSessions && shown.children.length === 0) return [];
			return [
				{
					project: shown,
					counts: rowStageCounts(filed, counted),
					switches: new Map(
						stageLists(project).flatMap(({ stage }) =>
							stage === null || stage === "pinned"
								? []
								: [[stage, showsStage(choices, id, stage)] as const],
						),
					),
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
			shownIds: cleanRowIds(isList ? NONE : groups, openId, (id) =>
				opened.includes(id),
			),
		};
	}, [isClean, layout, choices, all, openId, opened]);
}
