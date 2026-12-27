import { useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef } from "react";
import { useMatchRoute } from "renderer/hooks/useMatchRoute";
import { useHotkey } from "renderer/hotkeys";
import { reportRendererError } from "renderer/lib/report-renderer-error";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { useDeletingWorkspacesStore } from "renderer/routes/_authenticated/_dashboard/stores/deletingWorkspacesStore";
import { navigateToWorkspace } from "renderer/routes/_authenticated/_dashboard/utils/workspace-navigation";
import { useDashboardSidebarState } from "renderer/routes/_authenticated/hooks/useDashboardSidebarState";
import { isLaneRowInView } from "../../utils/activeRowScroll";
import { watchCommand } from "../../utils/commandHeld";
import { scrollUnderPins } from "../../utils/pinnedHeaders";
import {
	numberProjects,
	type ProjectTarget,
	pickNumberTarget,
	useProjectNumbersStore,
} from "../../utils/projectNumbers";
import { useRowPlacesStore } from "../../utils/rowPlaces";

/** Long enough for a project or folder to finish opening (the sidebar's collapse runs 150ms). */
const OPEN_MS = 200;
/** On the four-session grid, ⌘1 to ⌘4 pick a tile: FleetGrid stops them before they get here. */
const GRID_TILES = 4;

function scrollToFolder({ projectId, folderId }: ProjectTarget): void {
	const target = document.querySelector(
		folderId === null
			? `[data-fleet-project="${CSS.escape(projectId)}"]`
			: `[data-fleet-folder-id="${CSS.escape(folderId)}"]`,
	);
	if (target) scrollUnderPins(target);
}

/**
 * ⌘1 to ⌘9 open the first nine projects at their Quick folder, and each
 * project's row shows its number while ⌘ is held.
 * `projects` is the list as drawn, `foldedGroupIds` the folded parts of it, and
 * `revealCollapsed` whether a jump may open a closed project or folder.
 */
export function useProjectNumbers(
	projects: readonly DashboardSidebarProject[],
	foldedGroupIds: ReadonlySet<string | null>,
	revealCollapsed: boolean,
): void {
	const navigate = useNavigate();
	const { expandProject, expandSection } = useDashboardSidebarState();
	const numbered = useMemo(
		() =>
			numberProjects(projects, ({ groupId }) => !foldedGroupIds.has(groupId)),
		[projects, foldedGroupIds],
	);
	const isGrid = useMatchRoute()({ to: "/fleet" }) !== false;
	useEffect(() => {
		const ids = numbered.map(({ id }, at) =>
			isGrid && at < GRID_TILES ? null : id,
		);
		useProjectNumbersStore.getState().setIds(ids);
	}, [numbered, isGrid]);
	useEffect(() => () => useProjectNumbersStore.getState().setIds([]), []);
	useEffect(() => watchCommand(), []);

	const scrollTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
	useEffect(() => () => clearTimeout(scrollTimer.current), []);

	const jump = (number: number) => {
		const projectId = useProjectNumbersStore.getState().ids[number - 1];
		const project = numbered.find(({ id }) => id === projectId);
		if (!project) return;
		const { deletingIds } = useDeletingWorkspacesStore.getState();
		const target = pickNumberTarget(project, (id) => !deletingIds.has(id));
		if (!target) return;
		const { workspaceId, folderId } = target;
		const isStillHere = () => {
			const [place] = useRowPlacesStore.getState().places;
			return place?.id === workspaceId && place.section === "lanes";
		};
		useRowPlacesStore.getState().enter("lanes", workspaceId);
		clearTimeout(scrollTimer.current);
		void navigateToWorkspace(workspaceId, navigate)
			.then(() => {
				if (!isStillHere()) return;
				if (revealCollapsed) {
					expandProject(project.id);
					if (folderId !== null) expandSection(folderId);
				}
				clearTimeout(scrollTimer.current);
				if (isLaneRowInView(workspaceId)) return;
				scrollTimer.current = setTimeout(() => {
					if (isStillHere()) scrollToFolder(target);
				}, OPEN_MS);
			})
			.catch((error) => {
				useRowPlacesStore.getState().failed(workspaceId);
				reportRendererError(error);
			});
	};

	useHotkey("JUMP_TO_WORKSPACE_1", () => jump(1));
	useHotkey("JUMP_TO_WORKSPACE_2", () => jump(2));
	useHotkey("JUMP_TO_WORKSPACE_3", () => jump(3));
	useHotkey("JUMP_TO_WORKSPACE_4", () => jump(4));
	useHotkey("JUMP_TO_WORKSPACE_5", () => jump(5));
	useHotkey("JUMP_TO_WORKSPACE_6", () => jump(6));
	useHotkey("JUMP_TO_WORKSPACE_7", () => jump(7));
	useHotkey("JUMP_TO_WORKSPACE_8", () => jump(8));
	useHotkey("JUMP_TO_WORKSPACE_9", () => jump(9));
}
