import { useRouter } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useMatchRoute } from "renderer/hooks/useMatchRoute";
import { useHotkey } from "renderer/hotkeys";
import { reportRendererError } from "renderer/lib/report-renderer-error";
import { sectionInView } from "renderer/routes/_authenticated/_dashboard/fleet/utils/activeRowScroll";
import { useRowPlacesStore } from "renderer/routes/_authenticated/_dashboard/fleet/utils/rowPlaces";
import { pickRowStep } from "renderer/routes/_authenticated/_dashboard/fleet/utils/rowStep";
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

interface WorkspaceLocation {
	/** Null for the Sessions section — no project row to expand. */
	projectId: string | null;
	sectionId: string | null;
}

const MAX_SHORTCUT_COUNT = 9;

const stepFailed = (workspaceId: string) => (error: unknown) => {
	useRowPlacesStore.getState().failed(workspaceId);
	reportRendererError(error);
};

function haveSameIds(left: string[], right: string[]): boolean {
	return (
		left.length === right.length &&
		left.every((id, index) => id === right[index])
	);
}

function useStableWorkspaceShortcutLabels(
	workspaces: Array<{ id: string }>,
): Map<string, string> {
	const previousRef = useRef<{
		workspaceIds: string[];
		labels: Map<string, string>;
	} | null>(null);

	return useMemo(() => {
		const workspaceIds = workspaces
			.slice(0, MAX_SHORTCUT_COUNT)
			.map((workspace) => workspace.id);
		const previous = previousRef.current;
		if (previous && haveSameIds(previous.workspaceIds, workspaceIds)) {
			return previous.labels;
		}

		const labels = new Map(
			workspaceIds.map((workspaceId, index) => [workspaceId, `⌘${index + 1}`]),
		);
		previousRef.current = { workspaceIds, labels };
		return labels;
	}, [workspaces]);
}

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
}

export function useDashboardSidebarShortcuts(
	groups: DashboardSidebarProject[],
	sessionWorkspaces: DashboardSidebarWorkspace[] = [],
	sessionChildren: DashboardSidebarProjectChild[] = [],
	{
		revealCollapsed = true,
		pinnedWorkspaces = [],
		shownIds,
	}: UseDashboardSidebarShortcutsOptions = {},
) {
	const router = useRouter();
	const { expandProject, expandSection } = useDashboardSidebarState();
	const deletingIds = useDeletingWorkspacesStore((state) => state.deletingIds);
	const flattenedWorkspaces = useMemo(
		() =>
			[
				...groups.flatMap((project) =>
					getProjectChildrenWorkspaces(project.children),
				),
				...sessionWorkspaces,
				// A destroy in flight keeps its row until the archive commit —
				// don't hand shortcuts a workspace that is about to vanish.
			].filter((workspace) => !deletingIds.has(workspace.id)),
		[groups, sessionWorkspaces, deletingIds],
	);
	const workspaceShortcutLabels =
		useStableWorkspaceShortcutLabels(flattenedWorkspaces);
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
		const map = new Map<string, WorkspaceLocation>();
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

	const switchToWorkspace = useCallback(
		(index: number) => {
			const workspace = flattenedWorkspaces[index];
			if (workspace) {
				useRowPlacesStore.getState().enter("lanes", workspace.id, true);
				void navigateToWorkspaceAndThen(workspace.id, router, () => {
					if (revealCollapsed) revealWorkspace(workspace.id);
				}).catch(stepFailed(workspace.id));
			}
		},
		[flattenedWorkspaces, router, revealCollapsed, revealWorkspace],
	);

	useHotkey("JUMP_TO_WORKSPACE_1", () => switchToWorkspace(0));
	useHotkey("JUMP_TO_WORKSPACE_2", () => switchToWorkspace(1));
	useHotkey("JUMP_TO_WORKSPACE_3", () => switchToWorkspace(2));
	useHotkey("JUMP_TO_WORKSPACE_4", () => switchToWorkspace(3));
	useHotkey("JUMP_TO_WORKSPACE_5", () => switchToWorkspace(4));
	useHotkey("JUMP_TO_WORKSPACE_6", () => switchToWorkspace(5));
	useHotkey("JUMP_TO_WORKSPACE_7", () => switchToWorkspace(6));
	useHotkey("JUMP_TO_WORKSPACE_8", () => switchToWorkspace(7));
	useHotkey("JUMP_TO_WORKSPACE_9", () => switchToWorkspace(8));

	const matchRoute = useMatchRoute();
	const currentWorkspaceMatch = matchRoute({
		to: "/workspace/$workspaceId",
		fuzzy: true,
	});
	const currentWorkspaceId =
		currentWorkspaceMatch !== false ? currentWorkspaceMatch.workspaceId : null;

	useEffect(() => {
		useRowPlacesStore.getState().opened(currentWorkspaceId);
	}, [currentWorkspaceId]);

	const stepWorkspace = (direction: 1 | -1) => {
		if (!currentWorkspaceId) return;
		const { copies, places, enter } = useRowPlacesStore.getState();
		const seenIn = sectionInView(currentWorkspaceId);
		const from =
			places.find((place) => place.id === currentWorkspaceId) ??
			(seenIn && { section: seenIn, id: currentWorkspaceId, index: -1 });
		const target = pickRowStep(
			copies,
			navigationIds,
			currentWorkspaceId,
			from,
			direction,
			({ section, id }) =>
				!deletingIds.has(id) &&
				(section !== "lanes" || !shownIds || shownIds.has(id)),
		);
		if (!target) return;
		enter(target.section, target.id, true);
		void navigateToWorkspaceAndThen(target.id, router, () => {
			if (revealCollapsed && !shownIds) revealWorkspace(target.id);
		}).catch(stepFailed(target.id));
	};
	useHotkey("PREV_WORKSPACE", () => stepWorkspace(-1));
	useHotkey("NEXT_WORKSPACE", () => stepWorkspace(1));

	return workspaceShortcutLabels;
}
