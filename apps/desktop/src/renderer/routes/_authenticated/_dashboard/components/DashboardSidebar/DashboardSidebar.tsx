import { useLingui } from "@lingui/react/macro";
import { FEATURE_FLAGS } from "@superset/shared/constants";
import { OverflowFadeContainer } from "@superset/ui/overflow-fade-container";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import { useNavigate } from "@tanstack/react-router";
import { useFeatureFlagEnabled } from "posthog-js/react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HiOutlineCog6Tooth } from "react-icons/hi2";
import {
	SidebarCardSlot,
	useHiringCard,
	usePaymentFailedCard,
	useReleaseNotesCard,
} from "renderer/components/SidebarCardSlot";
import { UpdatesPill } from "renderer/components/UpdatesPill";
import { useCloudWorkspaces } from "renderer/hooks/useCloudWorkspaces";
import { useMatchRoute } from "renderer/hooks/useMatchRoute";
import { useParadevShell } from "renderer/hooks/useParadevShell";
import { useUserPreferences } from "renderer/hooks/useUserPreferences";
import { useHotkeyDisplay } from "renderer/hotkeys";
import { ChatsSidebar } from "renderer/routes/_authenticated/_dashboard/chats/components/ChatsSidebar";
import { ParadevAnywhereButton } from "renderer/routes/_authenticated/_dashboard/components/ParadevAnywhereButton";
import { OrganizationDropdown } from "renderer/routes/_authenticated/_dashboard/components/TopBar/components/OrganizationDropdown";
import { FleetChatsAhead } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetChatsAhead";
import { FleetCleanList } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetCleanList";
import { FleetGlideList } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetGlideList";
import { FleetHoldDragWatch } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetHoldDragWatch";
import { FleetPinnedHeaders } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetPinnedHeaders";
import { FleetPrioritySection } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetPrioritySection";
import { FleetQueueSection } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetQueueSection";
import { FleetRecentSection } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetRecentSection";
import { useCleanView } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useCleanView";
import { useFleetProjectTiers } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useFleetProjectTiers";
import { useLeavingLanes } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useLeavingLanes";
import { useLeavingRows } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useLeavingRows";
import { useProjectJump } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useProjectJump";
import { useProjectNumbers } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useProjectNumbers";
import { enterClickedRow } from "renderer/routes/_authenticated/_dashboard/fleet/utils/activeRowScroll";
import { fleetShownRows } from "renderer/routes/_authenticated/_dashboard/fleet/utils/afterClose";
import { useFleetSettings } from "renderer/routes/_authenticated/_dashboard/fleet/utils/fleetSettings";
import {
	idsOnGoneMacs,
	useGoneMacsStore,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/goneMacs";
import {
	useHeldValue,
	useSidebarHold,
	useSidebarPointer,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/holdSidebar";
import {
	LeavingIdsProvider,
	LeavingNowProvider,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/leavingRowsContext";
import { useOpenedFoldersStore } from "renderer/routes/_authenticated/_dashboard/fleet/utils/openedFolders";
import { orderFleetSidebar } from "renderer/routes/_authenticated/_dashboard/fleet/utils/orderSidebar";
import { filedAsking } from "renderer/routes/_authenticated/_dashboard/fleet/utils/priorityRows";
import {
	FLEET_HIDDEN,
	FLEET_INACTIVE,
	hiddenTierProjects,
	orderProjectsByTier,
	tierDropOrder,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/projectTiers";
import { useShownOrderStore } from "renderer/routes/_authenticated/_dashboard/fleet/utils/shownOrder";
import { fleetSidebarCards } from "renderer/routes/_authenticated/_dashboard/fleet/utils/sidebarCards";
import { FLEET_LIST_EDGE } from "renderer/routes/_authenticated/_dashboard/fleet/utils/sidebarLayout";
import { useTierCollapseStore } from "renderer/routes/_authenticated/_dashboard/fleet/utils/tierCollapse";
import { useIsChatSection } from "renderer/routes/_authenticated/_dashboard/hooks/useIsChatSection";
import { useDashboardSidebarState } from "renderer/routes/_authenticated/hooks/useDashboardSidebarState";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { useNotificationStore } from "renderer/stores/notifications";
import { useReleaseNotesCardStore } from "renderer/stores/release-notes-card";
import { useSidebarSectionsCollapseStore } from "renderer/stores/sidebar-sections-collapse";
import { DashboardSidebarGithubNotice } from "./components/DashboardSidebarGithubNotice";
import { DashboardSidebarHeader } from "./components/DashboardSidebarHeader";
import { DashboardSidebarHoverCardOverlay } from "./components/DashboardSidebarHoverCardOverlay";
import { DashboardSidebarLanesView } from "./components/DashboardSidebarLanesView";
import { DashboardSidebarSectionRenameProvider } from "./components/DashboardSidebarSectionRenameContext";
import { useGettingStartedCard } from "./components/GettingStartedCard";
import { useSetupScriptCard } from "./components/SetupScriptCard";
import { useBlockedDragNotice } from "./hooks/useBlockedDragNotice";
import { useDashboardSidebarData } from "./hooks/useDashboardSidebarData";
import { useDashboardSidebarShortcuts } from "./hooks/useDashboardSidebarShortcuts";
import { useMigrateLegacySidebarFolders } from "./hooks/useMigrateLegacySidebarFolders";
import { DashboardSidebarActionsProvider } from "./providers/DashboardSidebarActionsProvider";
import { DashboardSidebarDndProvider } from "./providers/DashboardSidebarDndProvider";
import { DashboardSidebarHoverProvider } from "./providers/DashboardSidebarHoverProvider";
import {
	DashboardSidebarProjectGroupsProvider,
	useDashboardSidebarProjectGroups,
} from "./providers/DashboardSidebarProjectGroupsProvider";
import { DashboardSidebarSelectionProvider } from "./providers/DashboardSidebarSelectionProvider";
import {
	DashboardSidebarWorkspaceStatusProvider,
	type SidebarStatusWorkspaceRef,
} from "./providers/DashboardSidebarWorkspaceStatusProvider";
import type { DashboardSidebarProject } from "./types";
import { collectSelectableWorkspaceIds } from "./utils/collectSelectableWorkspaceIds";
import {
	filterDashboardSidebarHiddenProjects,
	filterDashboardSidebarProjects,
} from "./utils/filterDashboardSidebarProjects";
import {
	filterDashboardSidebarProjectsByHost,
	matchesHostFilter,
} from "./utils/filterDashboardSidebarProjectsByHost";
import { planProjectDrop } from "./utils/planProjectDrop";
import { getProjectChildrenWorkspaces } from "./utils/projectChildren";
import { sortDashboardSidebarProjects } from "./utils/sortDashboardSidebarProjects";

/** Fleet: ⌘1 to ⌘9 open sections and projects, so no workspace row shows a shortcut. */
const NO_WORKSPACE_LABELS = new Map<string, string>();
/** Fleet: in clean mode its projects hold every row, and none is folded. */
const NO_ROWS: never[] = [];
const NO_FOLDED_GROUPS: ReadonlySet<string | null> = new Set();

interface DashboardSidebarProps {
	isCollapsed?: boolean;
}

const DashboardSidebarContent = memo(function DashboardSidebarContent({
	isCollapsed = false,
}: DashboardSidebarProps) {
	const { t } = useLingui();
	const isChannelsEnabled =
		useFeatureFlagEnabled(FEATURE_FLAGS.CHANNELS) === true;
	const {
		hiddenProjects,
		githubStatus,
		refreshWorkspacePullRequest,
		toggleProjectCollapsed,
		...sidebarRows
	} = useDashboardSidebarData();
	// Fleet: rows hold still under the pointer, and settle once it leaves.
	const {
		isHeld: isFleetHeld,
		isDragging: isFleetDragging,
		setDragging: setFleetDragging,
		...fleetHold
	} = useSidebarPointer();
	const isParadevShell = useParadevShell();
	const isChatSection = useIsChatSection();
	// Fleet: a row stays put for 5 seconds after its status changes, with the new one on it.
	const { shown: placedRows, leavingNow } = useLeavingRows(sidebarRows, {
		isHeld: isFleetHeld,
		isOff: isFleetDragging || (isParadevShell && isChatSection),
	});
	const { groups, pinnedWorkspaces, sessionWorkspaces, sessionChildren } =
		placedRows;
	const {
		deleteSection,
		reorderProjects,
		renameSection,
		toggleSectionCollapsed,
	} = useDashboardSidebarState();
	const { groups: projectGroups } = useDashboardSidebarProjectGroups();
	const { moveToTier, showProject } = useFleetProjectTiers();
	const isInactiveFolded = useTierCollapseStore((s) => s.collapsed.inactive);
	const showHiddenProject = useCallback(
		(projectId: string) => {
			const hidden = hiddenProjects.find((item) => item.id === projectId);
			if (hidden) showProject(projectId, hidden.name);
		},
		[hiddenProjects, showProject],
	);
	// Converts legacy uuid-keyed folders to tag-backed folders in the
	// background; retries whenever the workspace cache changes.
	useMigrateLegacySidebarFolders();
	const navigate = useNavigate();
	const matchRoute = useMatchRoute();
	const settingsHotkey = useHotkeyDisplay("OPEN_SETTINGS").text;
	const isSettingsOpen = !!matchRoute({ to: "/settings", fuzzy: true });
	const footerRef = useRef<HTMLDivElement>(null);
	const { activeHostUrl } = useLocalHostService();
	const workspaceRouteMatch = matchRoute({ to: "/workspace/$workspaceId" });
	const activeWorkspaceId = workspaceRouteMatch
		? workspaceRouteMatch.workspaceId
		: null;
	const isProjectsFolded = useSidebarSectionsCollapseStore(
		(s) => s.collapsed.workspaces,
	);
	const {
		preferences,
		setSidebarProjectSortMode,
		setSidebarProjectHostFilter,
	} = useUserPreferences();
	const sortMode = preferences.sidebarProjectSortMode;
	// The icon rail has no control for the filter, so it rests there.
	const hostFilter = isCollapsed ? "all" : preferences.sidebarProjectHostFilter;
	const [projectFilterQuery, setProjectFilterQuery] = useState("");
	// The icon rail hides the Projects header (and its filter input); a
	// filter left active there would invisibly hide projects.
	useEffect(() => {
		if (isCollapsed) setProjectFilterQuery("");
	}, [isCollapsed]);

	// Local project order — syncs from groups, updated on drag end
	const [projectOrder, setProjectOrder] = useState(() =>
		groups.map((p) => p.id),
	);
	useEffect(() => {
		setProjectOrder((current) => {
			const next = groups.map((p) => p.id);
			return next.length === current.length &&
				next.every((id, index) => id === current[index])
				? current
				: next;
		});
	}, [groups]);

	const orderedGroups = useMemo(() => {
		const byId = new Map(groups.map((g) => [g.id, g]));
		return orderProjectsByTier(
			projectOrder
				.map((id) => byId.get(id))
				.filter((g): g is DashboardSidebarProject => g != null),
			projectGroups,
		);
	}, [groups, projectOrder, projectGroups]);

	const goneMacs = useGoneMacsStore((state) => state.gone);
	// Sort, then filter, as derived views: `orderedGroups` and the persisted
	// tabOrder stay untouched, so Manual restores the drag order exactly.
	const sortFleetGroups = useCallback(
		(projects: DashboardSidebarProject[]) =>
			sortMode === "manual"
				? orderFleetSidebar(projects, undefined, goneMacs)
				: sortDashboardSidebarProjects(projects, sortMode),
		[sortMode, goneMacs],
	);
	const fleetSortedGroups = useMemo(
		() => sortFleetGroups(orderedGroups),
		[sortFleetGroups, orderedGroups],
	);
	const sortedGroups = useSidebarHold(
		fleetSortedGroups,
		isFleetHeld && sortMode === "manual",
	);
	const hostFilteredGroups = useMemo(
		() => filterDashboardSidebarProjectsByHost(sortedGroups, hostFilter),
		[sortedGroups, hostFilter],
	);
	const displayedPinnedWorkspaces = useMemo(
		() =>
			hostFilter === "all"
				? pinnedWorkspaces
				: pinnedWorkspaces.filter((workspace) =>
						matchesHostFilter(workspace, hostFilter),
					),
		[pinnedWorkspaces, hostFilter],
	);
	const displayedSessionWorkspaces = useMemo(
		() =>
			hostFilter === "all"
				? sessionWorkspaces
				: sessionWorkspaces.filter((workspace) =>
						matchesHostFilter(workspace, hostFilter),
					),
		[sessionWorkspaces, hostFilter],
	);
	const displayedGroups = useMemo(
		() =>
			filterDashboardSidebarProjects(hostFilteredGroups, projectFilterQuery),
		[hostFilteredGroups, projectFilterQuery],
	);
	const displayedHiddenProjects = useMemo(
		() =>
			hiddenTierProjects(
				filterDashboardSidebarHiddenProjects(
					hiddenProjects,
					projectFilterQuery,
				),
			),
		[hiddenProjects, projectFilterQuery],
	);
	const draggableProjects = useMemo(
		() =>
			isCollapsed
				? displayedGroups
				: [...displayedGroups, ...displayedHiddenProjects],
		[isCollapsed, displayedGroups, displayedHiddenProjects],
	);
	const trimmedFilterQuery = projectFilterQuery.trim();
	const isFilterActive = trimmedFilterQuery !== "" || hostFilter !== "all";
	// Fleet: Projects has no heading, except to say why the list isn't as the user left it.
	const isProjectsHeaderShown = isFilterActive || sortMode !== "manual";
	const workspacesListCollapsed = isProjectsHeaderShown && isProjectsFolded;
	const isHiddenProjectMatchShown =
		trimmedFilterQuery !== "" && displayedHiddenProjects.length > 0;
	const hasNoMatches =
		displayedGroups.length === 0 && !isHiddenProjectMatchShown;
	// The sort modes only reorder rows inside a project, so the project list
	// is still the manual order and stays draggable; only a filter, which
	// hides projects outright, makes a project drop unsafe to commit.
	const isProjectDragDisabled = isFilterActive;
	const isChildDragDisabled = sortMode !== "manual" || isFilterActive;
	useBlockedDragNotice({
		reason: isFilterActive ? "filter" : sortMode !== "manual" ? "sort" : null,
		onSwitchToManualOrder: () => setSidebarProjectSortMode("manual"),
		onClearFilter: () => {
			setProjectFilterQuery("");
			setSidebarProjectHostFilter("all");
		},
	});

	const collapsedProjectGroupIds = useMemo(
		() =>
			new Set([
				...projectGroups
					.filter((group) => group.isCollapsed)
					.map((group) => group.id),
				...(isInactiveFolded && !isFilterActive ? [FLEET_INACTIVE] : []),
			]),
		[projectGroups, isInactiveFolded, isFilterActive],
	);
	const sessionsLaneCollapsed = useSidebarSectionsCollapseStore(
		(s) => s.collapsed.sessions,
	);
	// Scoped to what the sidebar actually shows: select-all and range-select
	// must not reach rows a filter or a collapse is hiding.
	const openedFolderIds = useOpenedFoldersStore((s) => s.ids);
	const laneWorkspaceIds = useMemo(
		() =>
			collectSelectableWorkspaceIds(
				[
					...displayedGroups.map((project) => ({
						isCollapsed:
							(project.groupId === null
								? workspacesListCollapsed
								: collapsedProjectGroupIds.has(project.groupId)) ||
							project.isCollapsed,
						children: project.children,
					})),
					{ isCollapsed: sessionsLaneCollapsed, children: sessionChildren },
				],
				new Set(openedFolderIds),
			),
		[
			displayedGroups,
			sessionChildren,
			sessionsLaneCollapsed,
			workspacesListCollapsed,
			collapsedProjectGroupIds,
			openedFolderIds,
		],
	);
	const activeProject = useMemo(() => {
		if (!activeWorkspaceId) return null;
		// A pinned active workspace renders outside its project group, so
		// resolve its project by id instead.
		const pinned = pinnedWorkspaces.find(
			(workspace) => workspace.id === activeWorkspaceId,
		);
		if (pinned) {
			return groups.find((project) => project.id === pinned.projectId) ?? null;
		}
		for (const project of groups) {
			for (const child of project.children) {
				if (
					child.type === "workspace" &&
					child.workspace.id === activeWorkspaceId
				) {
					return project;
				}
				if (child.type === "section") {
					for (const ws of child.section.workspaces) {
						if (ws.id === activeWorkspaceId) return project;
					}
				}
			}
		}
		return null;
	}, [groups, pinnedWorkspaces, activeWorkspaceId]);

	const goneIds = useMemo(
		() =>
			idsOnGoneMacs(
				[
					...pinnedWorkspaces,
					...groups.flatMap((project) =>
						getProjectChildrenWorkspaces(project.children),
					),
					...sessionWorkspaces,
				],
				goneMacs,
			),
		[pinnedWorkspaces, groups, sessionWorkspaces, goneMacs],
	);
	const heldGoneIds = useHeldValue(goneIds, isFleetHeld);
	const cleanView = useCleanView({
		isEnabled: !isCollapsed,
		projects: sortedGroups,
		pinnedWorkspaces,
		sessionChildren,
		openId: activeWorkspaceId,
		goneIds: heldGoneIds,
	});
	const leavingIds = useLeavingLanes({
		leavingNow,
		shown: sortedGroups,
		sessions: sessionChildren,
		sort: sortFleetGroups,
		cleanView,
		openId: activeWorkspaceId,
		goneIds: heldGoneIds,
	});
	const selectableWorkspaceIds = cleanView?.shownIds ?? laneWorkspaceIds;
	useEffect(() => {
		useShownOrderStore
			.getState()
			.setRows(
				cleanView || sortMode === "manual"
					? fleetShownRows(
							cleanView?.onScreen ?? sortedGroups,
							selectableWorkspaceIds,
						)
					: null,
			);
	}, [cleanView, sortMode, sortedGroups, selectableWorkspaceIds]);
	// Fleet: the lanes' rows ⌘↑ and ⌘↓ step through, pinned ones included. Priority, Recent and Queue report their own.
	const pinnedLaneCollapsed = useSidebarSectionsCollapseStore(
		(s) => s.collapsed.pinned,
	);
	const shownWorkspaceIds = useMemo(
		() =>
			new Set([
				...(pinnedLaneCollapsed || cleanView
					? []
					: displayedPinnedWorkspaces.map((workspace) => workspace.id)),
				...selectableWorkspaceIds,
			]),
		[
			pinnedLaneCollapsed,
			cleanView,
			displayedPinnedWorkspaces,
			selectableWorkspaceIds,
		],
	);

	const askingIds = useMemo(
		() => filedAsking(sidebarRows.groups),
		[sidebarRows.groups],
	);

	// The filtered view expands matches through derived objects, so a jump
	// must not toggle the persisted collapse state while it is active.
	useDashboardSidebarShortcuts(
		cleanView?.onScreen ?? sortedGroups,
		cleanView ? NO_ROWS : sessionWorkspaces,
		cleanView ? NO_ROWS : sessionChildren,
		{
			revealCollapsed: !isFilterActive,
			pinnedWorkspaces: cleanView ? NO_ROWS : pinnedWorkspaces,
			shownIds: shownWorkspaceIds,
			askingIds,
			goneIds,
		},
	);
	// Fleet: ⌘1 to ⌘9 open sections and projects. Not by the user's typed query, so a number stays put meanwhile.
	const foldedGroupIds = useMemo(
		() =>
			new Set<string | null>([
				...collapsedProjectGroupIds,
				...(workspacesListCollapsed ? [null] : []),
			]),
		[collapsedProjectGroupIds, workspacesListCollapsed],
	);
	useProjectNumbers(
		cleanView?.groups ?? hostFilteredGroups,
		cleanView ? NO_FOLDED_GROUPS : foldedGroupIds,
		cleanView ? NO_ROWS : sessionChildren,
		!isFilterActive && !cleanView,
	);
	// Fleet: ⌘⇧↑ and ⌘⇧↓ jump between the projects with a row on screen.
	const cleanIds = useMemo(
		() =>
			cleanView &&
			new Set(
				cleanView.groups.flatMap(({ children }) =>
					getProjectChildrenWorkspaces(children).map(({ id }) => id),
				),
			),
		[cleanView],
	);
	useProjectJump(
		cleanView?.groups ?? displayedGroups,
		pinnedWorkspaces,
		cleanIds ?? selectableWorkspaceIds,
		goneIds,
	);

	// Every workspace the sidebar can render (pinned, sessions, project rows) —
	// the status provider fans out bindings queries and event subscriptions for
	// these once, instead of per row. Deliberately unfiltered so subscriptions
	// don't churn per keystroke.
	const { workspaces: cloudWorkspaces, isFresh: isCloudListFresh } =
		useCloudWorkspaces();
	const pruneWorkspaceSeen = useNotificationStore(
		(state) => state.pruneWorkspaceSeen,
	);
	useEffect(() => {
		if (!cloudWorkspaces || !isCloudListFresh) return;
		const live = new Set(cloudWorkspaces.map((cloud) => cloud.id));
		for (const id of Object.keys(
			useNotificationStore.getState().workspaceSeenAt,
		)) {
			if (!live.has(id)) pruneWorkspaceSeen(id);
		}
	}, [cloudWorkspaces, isCloudListFresh, pruneWorkspaceSeen]);

	const statusWorkspaces = useMemo<SidebarStatusWorkspaceRef[]>(() => {
		const byId = new Map<string, SidebarStatusWorkspaceRef>();
		for (const workspace of pinnedWorkspaces) {
			byId.set(workspace.id, { id: workspace.id, hostId: workspace.hostId });
		}
		for (const workspace of sessionWorkspaces) {
			byId.set(workspace.id, { id: workspace.id, hostId: workspace.hostId });
		}
		for (const project of orderedGroups) {
			for (const workspace of getProjectChildrenWorkspaces(project.children)) {
				byId.set(workspace.id, { id: workspace.id, hostId: workspace.hostId });
			}
		}
		for (const cloud of cloudWorkspaces ?? []) {
			byId.set(cloud.id, {
				id: cloud.id,
				hostId: cloud.id,
				reportedStatus: cloud.agentStatus ?? null,
				reportedAt: cloud.agentStatusAt?.getTime() ?? null,
			});
		}
		return [...byId.values()];
	}, [pinnedWorkspaces, sessionWorkspaces, orderedGroups, cloudWorkspaces]);

	// Ordered by priority for the single card slot below — blocking first,
	// then actionable, then nags.
	const paymentFailedCard = usePaymentFailedCard({ surface: "v2" });
	const setupScriptCard = useSetupScriptCard({
		hostUrl: activeHostUrl,
		projectId: activeProject?.id ?? null,
		projectName: activeProject?.name ?? null,
	});
	const gettingStartedCard = useGettingStartedCard();
	const releaseNotesCard = useReleaseNotesCard();
	const isPreviewingReleaseNotes = useReleaseNotesCardStore(
		(s) => s.isPreviewing,
	);
	const hiringCard = useHiringCard({ surface: "v2" });

	const handleReorderProjects = useCallback(
		(
			reordered: string[],
			moved: { projectId: string; groupId: string | null },
		) => {
			const drop = planProjectDrop(
				orderedGroups,
				reordered,
				moved,
				isCollapsed,
			);
			if (!drop) return;
			const order = tierDropOrder(
				drop.order,
				new Set(hiddenProjects.map((project) => project.id)),
				drop,
			);
			setProjectOrder(order);
			reorderProjects(order);
			moveToTier(drop.projectId, drop.groupId);
			if (
				drop.groupId === FLEET_HIDDEN &&
				activeProject?.id === drop.projectId
			) {
				navigate({ to: "/workspaces" });
			}
		},
		[
			reorderProjects,
			moveToTier,
			orderedGroups,
			hiddenProjects,
			isCollapsed,
			activeProject,
			navigate,
		],
	);

	// Fleet: the notice sits in the Projects heading only while that heading is there.
	const showGithubInHeader =
		!isCollapsed &&
		!cleanView &&
		isProjectsHeaderShown &&
		githubStatus?.reason !== "auth";
	const githubNotice =
		githubStatus && !showGithubInHeader ? (
			<DashboardSidebarGithubNotice
				status={githubStatus}
				placement={isCollapsed ? "rail" : "row"}
			/>
		) : null;
	const allSections = useFleetSettings((state) => state.sections.all);
	const lists = cleanView ? (
		<FleetCleanList
			view={cleanView}
			pinnedWorkspaces={pinnedWorkspaces}
			projects={sortedGroups}
			folders={fleetSortedGroups}
			sessionWorkspaces={sessionWorkspaces}
			isHeld={isFleetHeld}
			onWorkspaceHover={refreshWorkspacePullRequest}
		/>
	) : (
		<>
			{!isCollapsed && (
				<FleetPrioritySection
					pinnedWorkspaces={displayedPinnedWorkspaces}
					projects={displayedGroups}
					folders={fleetSortedGroups}
					sessionWorkspaces={displayedSessionWorkspaces}
					isHeld={isFleetHeld}
					onWorkspaceHover={refreshWorkspacePullRequest}
				/>
			)}
			{!isCollapsed && allSections.includes("recent") && (
				<FleetRecentSection
					pinnedWorkspaces={displayedPinnedWorkspaces}
					projects={displayedGroups}
					folders={fleetSortedGroups}
					sessionWorkspaces={displayedSessionWorkspaces}
					onWorkspaceHover={refreshWorkspacePullRequest}
				/>
			)}
			{!isCollapsed && allSections.includes("queue") && (
				<FleetQueueSection
					pinnedWorkspaces={displayedPinnedWorkspaces}
					projects={displayedGroups}
					folders={fleetSortedGroups}
					sessionWorkspaces={displayedSessionWorkspaces}
					isHeld={isFleetHeld}
					onWorkspaceHover={refreshWorkspacePullRequest}
				/>
			)}
			<DashboardSidebarLanesView
				githubStatus={showGithubInHeader ? githubStatus : null}
				isCollapsed={isCollapsed}
				orderedGroups={orderedGroups}
				displayedGroups={displayedGroups}
				projectGroups={projectGroups}
				displayedHiddenProjects={displayedHiddenProjects}
				displayedPinnedWorkspaces={displayedPinnedWorkspaces}
				displayedSessionWorkspaces={displayedSessionWorkspaces}
				sessionChildren={sessionChildren}
				workspacesListCollapsed={workspacesListCollapsed}
				isProjectsHeaderShown={isProjectsHeaderShown}
				workspaceShortcutLabels={NO_WORKSPACE_LABELS}
				sortMode={sortMode}
				hostFilter={hostFilter}
				projectFilterQuery={projectFilterQuery}
				isFilterActive={isFilterActive}
				hasNoMatches={hasNoMatches}
				isProjectDragDisabled={isProjectDragDisabled}
				onSortModeChange={setSidebarProjectSortMode}
				onHostFilterChange={setSidebarProjectHostFilter}
				onProjectFilterQueryChange={setProjectFilterQuery}
				onShowHiddenProject={showHiddenProject}
				onWorkspaceHover={refreshWorkspacePullRequest}
				onToggleProjectCollapsed={toggleProjectCollapsed}
				onDeleteSection={deleteSection}
				onRenameSection={renameSection}
				onToggleSectionCollapsed={toggleSectionCollapsed}
			/>
		</>
	);
	const workspaceList = (
		<LeavingNowProvider value={leavingNow}>
			<LeavingIdsProvider value={leavingIds}>{lists}</LeavingIdsProvider>
		</LeavingNowProvider>
	);
	const cardSlot = (
		<SidebarCardSlot
			isCollapsed={isCollapsed}
			entries={fleetSidebarCards([
				isPreviewingReleaseNotes ? releaseNotesCard : null,
				paymentFailedCard,
				setupScriptCard,
				gettingStartedCard,
				releaseNotesCard,
				hiringCard,
			])}
		/>
	);

	return (
		<DashboardSidebarSelectionProvider
			availableWorkspaceIds={selectableWorkspaceIds}
			activeWorkspaceId={activeWorkspaceId}
		>
			<DashboardSidebarSectionRenameProvider>
				<DashboardSidebarHoverProvider>
					<DashboardSidebarWorkspaceStatusProvider
						workspaces={statusWorkspaces}
						activeWorkspaceId={activeWorkspaceId}
					>
						{/* Port data comes from the single DashboardSidebarPortsProvider in the
						    dashboard layout, which wraps this sidebar. */}
						<DashboardSidebarHoverCardOverlay>
							<DashboardSidebarDndProvider
								projects={draggableProjects}
								pinnedWorkspaces={pinnedWorkspaces}
								sessionChildren={sessionChildren}
								isSidebarCollapsed={isCollapsed}
								workspaceShortcutLabels={NO_WORKSPACE_LABELS}
								onReorderProjects={handleReorderProjects}
								isProjectDragDisabled={isProjectDragDisabled}
								isChildDragDisabled={isChildDragDisabled}
							>
								<FleetHoldDragWatch onDragging={setFleetDragging} />
								<FleetChatsAhead />
								{isParadevShell ? (
									!isCollapsed && (
										<div
											className="flex h-full flex-col"
											data-workspace-selection-surface
											{...fleetHold}
											onClickCapture={enterClickedRow}
											onContextMenuCapture={enterClickedRow}
										>
											<OverflowFadeContainer
												fadeEdges={["top", "bottom"]}
												className={cn(
													"flex-1 overflow-y-auto hide-scrollbar",
													!isChatSection && FLEET_LIST_EDGE,
												)}
											>
												{isChannelsEnabled && isChatSection && <ChatsSidebar />}
												{!isChatSection && (
													<>
														<div className="h-1" />
														<FleetGlideList>
															{githubNotice}
															{workspaceList}
														</FleetGlideList>
														<FleetPinnedHeaders
															projects={
																cleanView ? sortedGroups : displayedGroups
															}
															pinnedWorkspaces={
																cleanView
																	? pinnedWorkspaces
																	: displayedPinnedWorkspaces
															}
															sessionWorkspaces={
																cleanView
																	? sessionWorkspaces
																	: displayedSessionWorkspaces
															}
															sessionChildren={sessionChildren}
															folders={fleetSortedGroups}
															cleanView={cleanView}
														/>
													</>
												)}
											</OverflowFadeContainer>
											{cardSlot}
										</div>
									)
								) : (
									<div
										className="flex h-full flex-col border-r border-border bg-sidebar dark:bg-muted/35"
										data-workspace-selection-surface
										{...fleetHold}
										onClickCapture={enterClickedRow}
										onContextMenuCapture={enterClickedRow}
									>
										<DashboardSidebarHeader isCollapsed={isCollapsed} />

										<OverflowFadeContainer
											fadeEdges={["top", "bottom"]}
											className="flex-1 overflow-y-auto hide-scrollbar"
										>
											{githubNotice}
											{isChannelsEnabled && !isCollapsed && <ChatsSidebar />}
											<FleetGlideList>{workspaceList}</FleetGlideList>
										</OverflowFadeContainer>
										{cardSlot}
										<div
											ref={footerRef}
											className={cn(
												isCollapsed
													? "flex flex-col items-center gap-2 py-2"
													: "flex items-center gap-1 p-2",
											)}
										>
											{isCollapsed ? (
												<OrganizationDropdown variant="collapsed" />
											) : (
												<div className="min-w-0 flex-1">
													<OrganizationDropdown variant="expanded" />
												</div>
											)}

											<UpdatesPill isCollapsed={isCollapsed} />
											<ParadevAnywhereButton
												variant="footer"
												side={isCollapsed ? "right" : "top"}
												anchorRef={isCollapsed ? undefined : footerRef}
											/>
											<Tooltip delayDuration={300}>
												<TooltipTrigger asChild>
													<button
														type="button"
														aria-label={t({
															message: "Settings",
														})}
														onClick={() =>
															navigate({ to: "/settings/account" })
														}
														className={cn(
															"flex size-8 shrink-0 items-center justify-center rounded-md transition-colors",
															isSettingsOpen
																? "bg-fill-selected text-muted-foreground"
																: "text-muted-foreground hover:bg-fill-hover",
														)}
													>
														<HiOutlineCog6Tooth className="size-3.5" />
													</button>
												</TooltipTrigger>
												<TooltipContent side={isCollapsed ? "right" : "top"}>
													{settingsHotkey !== "Unassigned"
														? t({
																message: `Settings (${settingsHotkey})`,
															})
														: t({
																message: "Settings",
															})}
												</TooltipContent>
											</Tooltip>
										</div>
									</div>
								)}
							</DashboardSidebarDndProvider>
						</DashboardSidebarHoverCardOverlay>
					</DashboardSidebarWorkspaceStatusProvider>
				</DashboardSidebarHoverProvider>
			</DashboardSidebarSectionRenameProvider>
		</DashboardSidebarSelectionProvider>
	);
});

export const DashboardSidebar = memo(function DashboardSidebar(
	props: DashboardSidebarProps,
) {
	return (
		<DashboardSidebarActionsProvider>
			<DashboardSidebarProjectGroupsProvider>
				<DashboardSidebarContent {...props} />
			</DashboardSidebarProjectGroupsProvider>
		</DashboardSidebarActionsProvider>
	);
});
