import { useRouter } from "@tanstack/react-router";
import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
} from "react";
import { useMatchRoute } from "renderer/hooks/useMatchRoute";
import { useHotkey } from "renderer/hotkeys";
import { reportRendererError } from "renderer/lib/report-renderer-error";
import { rowPlaceOf } from "renderer/routes/_authenticated/_dashboard/fleet/utils/activeRowScroll";
import {
	type LaneFolder,
	useRowPlacesStore,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/rowPlaces";
import { pickRowStep } from "renderer/routes/_authenticated/_dashboard/fleet/utils/rowStep";
import { stepSpotOf } from "renderer/routes/_authenticated/_dashboard/fleet/utils/stepSpot";
import { useDeletingWorkspacesStore } from "renderer/routes/_authenticated/_dashboard/stores/deletingWorkspacesStore";
import { navigateToWorkspaceAndThen } from "renderer/routes/_authenticated/_dashboard/utils/workspace-navigation";
import { useDashboardSidebarState } from "renderer/routes/_authenticated/hooks/useDashboardSidebarState";
import { useSidebarLaneOrderStore } from "renderer/stores/sidebar-lane-order";
import { useSidebarSectionsCollapseStore } from "renderer/stores/sidebar-sections-collapse";
import type {
	DashboardSidebarProject,
	DashboardSidebarProjectChild,
	DashboardSidebarWorkspace,
} from "../../types";
import { getProjectChildrenWorkspaces } from "../../utils/projectChildren";

/** Long enough for the sidebar to scroll to the session just opened. */
const SCROLL_MS = 500;

const stepFailed = (workspaceId: string) => (error: unknown) => {
	useRowPlacesStore.getState().failed(workspaceId);
	reportRendererError(error);
};

interface UseDashboardSidebarShortcutsOptions {
	pinnedWorkspaces?: DashboardSidebarWorkspace[];
	/**
	 * Expand a collapsed project/folder so the target row is visible after the
	 * jump. Off while the Projects filter is active: the filtered view already
	 * shows matches expanded through derived objects, so the toggle would
	 * only rewrite the persisted collapse state behind the user's back.
	 */
	revealCollapsed?: boolean;
	/**
	 * Fleet: the rows on screen. When given, Previous and Next Workspace pass
	 * over every other row and expand nothing.
	 */
	shownIds?: ReadonlySet<string>;
	/** Fleet: the sessions filed in a folder whose sessions wait on the user. */
	askingIds?: ReadonlySet<string>;
	/** Fleet: the sessions on a Mac that is gone, passed over too. */
	goneIds?: ReadonlySet<string>;
}

export function useDashboardSidebarShortcuts(
	groups: DashboardSidebarProject[],
	sessionWorkspaces: DashboardSidebarWorkspace[] = [],
	sessionChildren: DashboardSidebarProjectChild[] = [],
	{
		revealCollapsed = true,
		pinnedWorkspaces = [],
		shownIds,
		askingIds,
		goneIds,
	}: UseDashboardSidebarShortcutsOptions = {},
) {
	const router = useRouter();
	const { expandProject, expandSection } = useDashboardSidebarState();
	const deletingIds = useDeletingWorkspacesStore((state) => state.deletingIds);
	const laneOrder = useSidebarLaneOrderStore((state) => state.order);
	const navigationIds = useMemo(() => {
		const lanes = {
			pinned: pinnedWorkspaces,
			workspaces: groups.flatMap((project) =>
				getProjectChildrenWorkspaces(project.children),
			),
			sessions: sessionWorkspaces,
		};
		return laneOrder
			.flatMap((lane) => lanes[lane].map((workspace) => workspace.id))
			.filter((id) => !deletingIds.has(id));
	}, [laneOrder, pinnedWorkspaces, groups, sessionWorkspaces, deletingIds]);

	const workspaceLocations = useMemo(() => {
		const map = new Map<string, LaneFolder>();
		for (const project of groups) {
			for (const child of project.children) {
				if (child.type === "workspace") {
					map.set(child.workspace.id, {
						projectId: project.id,
						sectionId: null,
					});
					continue;
				}
				for (const workspace of child.section.workspaces) {
					map.set(workspace.id, {
						projectId: project.id,
						sectionId: child.section.id,
					});
				}
			}
		}
		for (const workspace of sessionWorkspaces) {
			map.set(workspace.id, {
				projectId: null,
				sectionId: null,
			});
		}
		for (const child of sessionChildren) {
			if (child.type !== "section") continue;
			for (const workspace of child.section.workspaces) {
				map.set(workspace.id, {
					projectId: null,
					sectionId: child.section.id,
				});
			}
		}
		return map;
	}, [groups, sessionWorkspaces, sessionChildren]);

	const revealWorkspace = useCallback(
		(workspaceId: string) => {
			if (pinnedWorkspaces.some((workspace) => workspace.id === workspaceId)) {
				const { collapsed, toggle } =
					useSidebarSectionsCollapseStore.getState();
				if (collapsed.pinned) toggle("pinned");
				return;
			}
			const location = workspaceLocations.get(workspaceId);
			if (!location) return;
			if (location.projectId !== null) {
				expandProject(location.projectId);
			}
			if (location.sectionId !== null) {
				expandSection(location.sectionId);
			}
		},
		[pinnedWorkspaces, workspaceLocations, expandProject, expandSection],
	);

	const matchRoute = useMatchRoute();
	const currentWorkspaceMatch = matchRoute({
		to: "/workspace/$workspaceId",
		fuzzy: true,
	});
	const currentWorkspaceId =
		currentWorkspaceMatch !== false ? currentWorkspaceMatch.workspaceId : null;

	// Fleet: a session's row can come after it opens, as at launch, and is scrolled to then.
	const isListed =
		currentWorkspaceId !== null && navigationIds.includes(currentWorkspaceId);
	const listedId = useRef<string | null>(null);
	useEffect(() => {
		if (
			currentWorkspaceId === null ||
			listedId.current !== currentWorkspaceId
		) {
			useRowPlacesStore.getState().opened(currentWorkspaceId);
			listedId.current = isListed ? currentWorkspaceId : null;
		}
		if (!currentWorkspaceId) return;
		// Opened from outside the sidebar: the user is on the row it scrolled to.
		const timer = setTimeout(() => {
			const { openId, places, enter } = useRowPlacesStore.getState();
			if (openId !== currentWorkspaceId || places.length > 0) return;
			const place = rowPlaceOf(currentWorkspaceId);
			if (place) enter(place.section, currentWorkspaceId);
		}, SCROLL_MS);
		return () => clearTimeout(timer);
	}, [currentWorkspaceId, isListed]);
	useLayoutEffect(() => {
		if (!shownIds) return;
		useRowPlacesStore.getState().setLanes(
			navigationIds.filter((id) => shownIds.has(id)),
			askingIds,
			workspaceLocations,
		);
	}, [navigationIds, shownIds, askingIds, workspaceLocations]);

	const stepWorkspace = (direction: 1 | -1) => {
		if (!currentWorkspaceId) return;
		const places = useRowPlacesStore.getState();
		const { copies, enter } = places;
		const target = pickRowStep(
			copies,
			navigationIds,
			currentWorkspaceId,
			rowPlaceOf(currentWorkspaceId),
			stepSpotOf(places),
			direction,
			({ section, id }) =>
				!deletingIds.has(id) &&
				!goneIds?.has(id) &&
				(section !== "lanes" || !shownIds || shownIds.has(id)),
		);
		if (!target) return;
		enter(target.section, target.id);
		void navigateToWorkspaceAndThen(target.id, router, () => {
			if (revealCollapsed && !shownIds) revealWorkspace(target.id);
		}).catch(stepFailed(target.id));
	};
	useHotkey("PREV_WORKSPACE", () => stepWorkspace(-1));
	useHotkey("NEXT_WORKSPACE", () => stepWorkspace(1));
}
