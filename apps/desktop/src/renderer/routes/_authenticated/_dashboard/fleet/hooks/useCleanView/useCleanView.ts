import { useLayoutEffect, useMemo, useState } from "react";
import type {
	DashboardSidebarProject,
	DashboardSidebarProjectChild,
	DashboardSidebarWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { getProjectChildrenWorkspaces } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/projectChildren";
import { useSidebarLaneOrderStore } from "renderer/stores/sidebar-lane-order";
import {
	CLEAN_SESSIONS_ID,
	cleanGroups,
	cleanRowIds,
} from "../../utils/cleanRows";
import { type CleanLayout, useFleetSettings } from "../../utils/fleetSettings";
import { useOpenedFoldersStore } from "../../utils/openedFolders";
import { orderFleetSidebar } from "../../utils/orderSidebar";

export interface CleanView {
	layout: CleanLayout;
	/** Every project with a session to list, in the sidebar's order. */
	groups: DashboardSidebarProject[];
	/** The ones listed under Priority: one of them, all, or none. */
	listed: DashboardSidebarProject[];
	/** The ones a press away, when one is listed. */
	others: DashboardSidebarProject[];
	/** The listed projects' rows on screen. */
	shownIds: ReadonlySet<string>;
	pickProject: (projectId: string) => void;
}

const DATE = new Date(0);

/**
 * What the sidebar lists in clean mode, or null while it's off. With one project
 * at a time, that is the open session's, or the one the user picked since. A session
 * opened from Priority leaves it as it is, so going down Priority doesn't change
 * the list under it.
 */
export function useCleanView({
	isEnabled,
	projects,
	pinnedWorkspaces,
	sessionChildren,
	openId,
	openProjectId,
}: {
	isEnabled: boolean;
	projects: DashboardSidebarProject[];
	pinnedWorkspaces: DashboardSidebarWorkspace[];
	sessionChildren: DashboardSidebarProjectChild[];
	openId: string | null;
	openProjectId: string | null;
}): CleanView | null {
	const isClean = useFleetSettings((state) => state.isClean) && isEnabled;
	const layout = useFleetSettings((state) => state.cleanLayout);
	const folded = useFleetSettings((state) => state.cleanFolded);
	const opened = useOpenedFoldersStore((state) => state.ids);
	const laneOrder = useSidebarLaneOrderStore((state) => state.order);
	const [pickedId, pickProject] = useState<string | null>(null);

	const groups = useMemo(() => {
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
		return cleanGroups(
			isSessionsFirst ? [...sessions, ...projects] : [...projects, ...sessions],
			pinnedWorkspaces,
			openId,
		);
	}, [isClean, projects, pinnedWorkspaces, sessionChildren, laneOrder, openId]);

	const ownerId =
		openId === null
			? undefined
			: groups.find(({ children }) =>
					getProjectChildrenWorkspaces(children).some(
						({ id }) => id === openId,
					),
				)?.id;
	const current =
		groups.find(({ id }) => id === pickedId) ??
		groups.find(({ id }) => id === openProjectId) ??
		groups[0];
	const currentId = current?.id ?? null;
	// Before the effect below, whose pick wins when both change.
	useLayoutEffect(() => pickProject(currentId), [currentId]);
	// biome-ignore lint/correctness/useExhaustiveDependencies: opening another session of the same project goes back to it too.
	useLayoutEffect(() => {
		if (ownerId !== undefined) pickProject(ownerId);
	}, [ownerId, openId]);

	return useMemo(() => {
		if (!isClean) return null;
		const listed =
			layout === "one"
				? groups.filter(({ id }) => id === currentId)
				: layout === "projects"
					? groups
					: [];
		return {
			layout,
			groups,
			listed,
			others:
				layout === "one" ? groups.filter(({ id }) => id !== currentId) : [],
			shownIds: cleanRowIds(listed, {
				isFlat: layout === "projects",
				openId,
				isWhole: (id) => opened.includes(id),
				isFolded: (stage) => stage !== null && folded.includes(stage),
			}),
			pickProject,
		};
	}, [isClean, layout, groups, currentId, openId, opened, folded]);
}
