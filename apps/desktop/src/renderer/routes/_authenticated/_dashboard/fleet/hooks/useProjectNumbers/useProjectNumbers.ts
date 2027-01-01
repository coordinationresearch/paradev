import { useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef } from "react";
import { useMatchRoute } from "renderer/hooks/useMatchRoute";
import { useHotkey } from "renderer/hotkeys";
import { reportRendererError } from "renderer/lib/report-renderer-error";
import type {
	DashboardSidebarProject,
	DashboardSidebarProjectChild,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { getProjectChildrenWorkspaces } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/projectChildren";
import { useDeletingWorkspacesStore } from "renderer/routes/_authenticated/_dashboard/stores/deletingWorkspacesStore";
import { navigateToWorkspace } from "renderer/routes/_authenticated/_dashboard/utils/workspace-navigation";
import { useDashboardSidebarState } from "renderer/routes/_authenticated/hooks/useDashboardSidebarState";
import { useSidebarSectionsCollapseStore } from "renderer/stores/sidebar-sections-collapse";
import { isRowInView } from "../../utils/activeRowScroll";
import { watchCommand } from "../../utils/commandHeld";
import { sidebarView, useFleetSettings } from "../../utils/fleetSettings";
import { scrollUnderPins } from "../../utils/pinnedHeaders";
import {
	type NumberedSection,
	numberIds,
	numberProjects,
	pickNumberTarget,
	useProjectNumbersStore,
} from "../../utils/projectNumbers";
import {
	COPY_SECTIONS,
	type CopySection,
	type RowSection,
	useRowPlacesStore,
} from "../../utils/rowPlaces";
import { useTierCollapseStore } from "../../utils/tierCollapse";

interface NumberTarget {
	/** Which of the session's rows the jump goes to. */
	section: RowSection;
	folderId: string | null;
	workspaceId: string;
}

/** Long enough for a project or folder to finish opening (the sidebar's collapse runs 150ms). */
const OPEN_MS = 200;
/** On the grid, ⌘1 to ⌘4 pick a session: FleetGrid stops them before they get here. */
const GRID_TILES = 4;

const isCopySection = (id: string): id is CopySection =>
	COPY_SECTIONS.some((section) => section === id);
const isSection = (id: string): id is NumberedSection =>
	id === "sessions" || isCopySection(id);

function scrollToHeader(id: string, folderId: string | null): void {
	const target = document.querySelector(
		folderId !== null
			? `[data-fleet-folder-id="${CSS.escape(folderId)}"]`
			: isSection(id)
				? `[data-fleet-section="${id}"], [data-fleet-section-start="${id}"]`
				: `[data-fleet-project="${CSS.escape(id)}"]`,
	);
	if (target) scrollUnderPins(target);
}

function unfoldSection(section: NumberedSection): void {
	const { collapsed, toggle } = useTierCollapseStore.getState();
	const lanes = useSidebarSectionsCollapseStore.getState();
	if (section === "sessions") {
		if (lanes.collapsed.sessions) lanes.toggle("sessions");
		return;
	}
	// In One list the number opens a row that shows already, and Queue's fold is the other views'.
	const isInOneList =
		section === "queue" && sidebarView(useFleetSettings.getState()) === "list";
	if (collapsed[section] && !isInOneList) toggle(section);
}

/** The first row the user can open. In Recent the first is often the open session, so its number goes to the one before. */
function pickRow(
	section: CopySection,
	canOpen: (id: string) => boolean,
): string | undefined {
	const rows = useProjectNumbersStore.getState().rows[section].filter(canOpen);
	const { openId } = useRowPlacesStore.getState();
	return (
		(section === "recent" ? rows.find((id) => id !== openId) : undefined) ??
		rows[0]
	);
}

/**
 * ⌘1 to ⌘3 open the first session in Priority, Recent and Queue, ⌘4 to ⌘8 the
 * first five projects at their Quick folder, and ⌘9 Sessions. Each one's row
 * shows its number while ⌘ is held.
 * `projects` is the list as drawn, `foldedGroupIds` the folded parts of it,
 * `sessionChildren` what Sessions lists, and `revealCollapsed` whether a jump
 * may open a closed project or folder.
 */
export function useProjectNumbers(
	projects: readonly DashboardSidebarProject[],
	foldedGroupIds: ReadonlySet<string | null>,
	sessionChildren: DashboardSidebarProjectChild[],
	revealCollapsed: boolean,
): void {
	const navigate = useNavigate();
	const { expandProject, expandSection } = useDashboardSidebarState();
	const numbered = useMemo(
		() =>
			numberProjects(projects, ({ groupId }) => !foldedGroupIds.has(groupId)),
		[projects, foldedGroupIds],
	);
	const rows = useProjectNumbersStore((state) => state.rows);
	const isGrid = useMatchRoute()({ to: "/fleet" }) !== false;
	useEffect(() => {
		const ids = numberIds(numbered, (section) =>
			section === "sessions"
				? getProjectChildrenWorkspaces(sessionChildren).length > 0
				: rows[section].length > 0,
		);
		useProjectNumbersStore
			.getState()
			.setIds(ids.map((id, at) => (isGrid && at < GRID_TILES ? null : id)));
	}, [numbered, rows, sessionChildren, isGrid]);
	useEffect(() => () => useProjectNumbersStore.getState().setIds([]), []);
	useEffect(() => watchCommand(), []);

	const scrollTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
	useEffect(() => () => clearTimeout(scrollTimer.current), []);

	const findTarget = (id: string): NumberTarget | null => {
		const { deletingIds } = useDeletingWorkspacesStore.getState();
		const canOpen = (workspaceId: string) => !deletingIds.has(workspaceId);
		if (isCopySection(id)) {
			const workspaceId = pickRow(id, canOpen);
			return workspaceId === undefined
				? null
				: { section: id, folderId: null, workspaceId };
		}
		const project =
			id === "sessions"
				? { id, children: sessionChildren }
				: numbered.find((project) => project.id === id);
		const target = project && pickNumberTarget(project, canOpen);
		return target ? { ...target, section: "lanes" } : null;
	};

	const jump = (number: number) => {
		const id = useProjectNumbersStore.getState().ids[number - 1];
		const target = id ? findTarget(id) : null;
		if (!id || !target) return;
		const { workspaceId, folderId, section } = target;
		const isStillHere = () => {
			const [place] = useRowPlacesStore.getState().places;
			return place?.id === workspaceId && place.section === section;
		};
		useRowPlacesStore.getState().enter(section, workspaceId);
		clearTimeout(scrollTimer.current);
		void navigateToWorkspace(workspaceId, navigate)
			.then(() => {
				if (!isStillHere()) return;
				if (isSection(id)) unfoldSection(id);
				else if (revealCollapsed) expandProject(id);
				if (revealCollapsed && folderId !== null) expandSection(folderId);
				clearTimeout(scrollTimer.current);
				if (isRowInView(workspaceId, section)) return;
				scrollTimer.current = setTimeout(() => {
					if (isStillHere()) scrollToHeader(id, folderId);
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
