import { describe, expect, test } from "bun:test";
// biome-ignore lint/style/noRestrictedImports: test file needs fs/path for source verification
import { readFileSync } from "node:fs";
// biome-ignore lint/style/noRestrictedImports: test file needs fs/path for source verification
import { join } from "node:path";

/**
 * Each upstream file the fork's sidebar touches, and what it must still
 * contain. A merge
 * conflict settled by taking upstream's side drops a touch point without
 * failing the typecheck; this fails instead. To put one back, take
 * upstream's hunk and add the line again: each is one to three lines.
 */
const DASHBOARD = join(import.meta.dir, "../../..");
const SIDEBAR = "components/DashboardSidebar";
const ROW = `${SIDEBAR}/components/DashboardSidebarWorkspaceItem/components/DashboardSidebarExpandedWorkspaceRow`;
const NEW_SESSION =
	"../components/DashboardNewWorkspaceModal/components/NewWorkspaceScreen";
const PROMPT_INPUT =
	"../../../../../../../packages/chat-ui/src/components/PromptInput";
const PACKAGES = "../../../../../../../packages";
const TERMINAL = "../../../lib/terminal";
const WORKSPACE = "workspace/$workspaceId";
const RECONCILE = `${WORKSPACE}/hooks/useReconcileAgentTabs`;

const TOUCHPOINTS: ReadonlyArray<readonly [string, readonly string[]]> = [
	[
		`${SIDEBAR}/components/DashboardSidebarSectionHeader/DashboardSidebarSectionHeader.tsx`,
		[
			"data-fleet-section={section}",
			'data-fleet-glide=""',
			"data-fleet-open={fleetOpen}",
			"{fleetLabel && (",
		],
	],
	[
		`${SIDEBAR}/components/DashboardSidebarSessionsSection/DashboardSidebarSessionsSection.tsx`,
		["fleetOpen={openMark}", "<FleetSectionLabel", "<FleetStageCounts"],
	],
	[
		`${SIDEBAR}/components/DashboardSidebarGroupHeader/DashboardSidebarGroupHeader.tsx`,
		['data-fleet-glide=""'],
	],
	[
		`${SIDEBAR}/components/DashboardSidebarCollapsible/DashboardSidebarCollapsible.tsx`,
		[
			"group-data-fleet-gliding/glide:[&[style*='height:_auto']]:overflow-visible",
		],
	],
	[
		`${SIDEBAR}/components/SortableWorkspaceItem/SortableWorkspaceItem.tsx`,
		["group-data-fleet-gliding/glide:overflow-visible"],
	],
	[
		`${SIDEBAR}/components/SidebarDragOverlay/SidebarDragOverlay.tsx`,
		["<FleetSectionLabel"],
	],
	[
		`${ROW}/DashboardSidebarExpandedWorkspaceRow.tsx`,
		[
			"<FleetTypeMark",
			"<FleetStepMark",
			"<FleetRowName",
			"<FleetRowTimeColumn",
			"<FleetRowSaid",
			"<FleetRowStage",
			"<FleetRowTrouble",
			"useIsNewSession(workspace)",
			"isNew={isNew}",
			"isClean && fleetCleanRowClass(isCopy)",
			"FLEET_ARCHIVE_PLACE",
			"fleetRowClass(resolvedIndentation)",
			"<FleetMacMark",
			"<FleetMacColumn",
			"hasMac={showsMac}",
			"skipsActiveRowScroll(localRef.current, workspace.id)",
			"data-fleet-row={workspace.id}",
			"data-fleet-gone={isMacGone || undefined}",
			"isMacGone && FLEET_GONE_ROW_CLASS",
			"data-fleet-row-project",
			"{renamePrefix && (",
			"data-fleet-open={openMark}",
		],
	],
	[
		`${SIDEBAR}/components/DashboardSidebarHoverCardOverlay/DashboardSidebarHoverCardOverlay.tsx`,
		[
			"<FleetSaidReader",
			"useFleetSaid(",
			"hoverCardHasNews(",
			"said={said}",
			"<FleetSessionCard",
		],
	],
	[
		`${SIDEBAR}/components/DashboardSidebarWorkspaceItem/components/DashboardSidebarWorkspaceHoverCardContent/DashboardSidebarWorkspaceHoverCardContent.tsx`,
		["<FleetHoverSaid", "<FleetHoverBranch"],
	],
	[
		"../../../components/MarqueeText/MarqueeText.tsx",
		["title={tooltip ? title : undefined}"],
	],
	[
		`${ROW}/components/DashboardSidebarWorkspaceHostGlyph/DashboardSidebarWorkspaceHostGlyph.tsx`,
		["if (fleetHidesHostGlyph(hostType)) return null;"],
	],
	[
		`${ROW}/components/DashboardSidebarWorkspaceChips/DashboardSidebarWorkspaceChips.tsx`,
		["fleetChipsClass(indentation, isInSection)"],
	],
	[
		`${SIDEBAR}/components/SortableSectionHeader/SortableSectionHeader.tsx`,
		[
			"<FleetFolderLabel",
			"count={section.workspaces.length}",
			"sectionId={section.id}",
			"className={FLEET_FOLDER_HEADER_CLASS}",
			"data-fleet-open={openMark}",
		],
	],
	[
		"workspace/$workspaceId/components/WorkspaceActivityMenu/WorkspaceActivityMenu.tsx",
		["<FleetAgentsGroup", "renderSubagent={agentRow}", "renderMoreMenu?.("],
	],
	[
		"workspace/$workspaceId/hooks/usePaneRegistry/usePaneRegistry.tsx",
		[
			"[AGENTS_PANE_KIND]: {",
			"<FleetAgentsPane",
			"the panel's menu has its buttons",
			'headerInTabBar: "small"',
			// The chat and private pages scroll behind the title bar's pills.
			"runsUnderTabBar: true, // Fleet",
			"hideHeader: (ctx) => ctx.pane.parentDirection === null,",
		],
	],
	[
		"workspace/$workspaceId/components/RightPaneNewTab/paneOptions.ts",
		['{ kind: "agents",', 'case "agents":'],
	],
	[
		"workspace/$workspaceId/utils/getPaneKey/getPaneKey.ts",
		["case AGENTS_PANE_KIND:"],
	],
	[
		`${SIDEBAR}/components/DashboardSidebarProjectSection/components/DashboardSidebarProjectRow/DashboardSidebarProjectRow.tsx`,
		[
			'data-fleet-glide=""',
			"fleetStats?: ReactNode;",
			"{!isRenaming && fleetStats}",
			"{!isRenaming && fleetNumber}",
			"FLEET_ICON_SLOT_CLASS,",
			"{fleetHoverIcon ?? (",
		],
	],
	[
		`${SIDEBAR}/components/DashboardSidebarProjectSection/DashboardSidebarProjectSection.tsx`,
		[
			"className={fleetProjectRowClass(",
			"<FleetProjectSection project={project}>",
			"project.groupId === FLEET_HIDDEN ?",
			"<FleetProjectNumber",
			"<FleetProjectStats",
			"onOpenFolder={toggleSectionCollapsed}",
			"onNewWorkspace={handleNewWorkspace}\n				onCreateSection",
		],
	],
	[
		`${SIDEBAR}/DashboardSidebar.tsx`,
		[
			"orderFleetSidebar(projects, undefined, goneMacs)",
			"sort: sortFleetGroups",
			"!isChatSection && FLEET_LIST_EDGE",
			"<FleetPrioritySection",
			"<FleetRecentSection",
			"<FleetQueueSection",
			"return orderProjectsByTier(",
			"projects={draggableProjects}",
			"moveToTier(drop.projectId, drop.groupId);",
			"useSidebarHold(",
			"useLeavingRows(sidebarRows, {",
			"<LeavingNowProvider value={leavingNow}>",
			"folders={fleetSortedGroups}",
			"isHeld={isFleetHeld}",
			"{...fleetHold}",
			"onClickCapture={enterClickedRow}",
			"<FleetHoldDragWatch onDragging={setFleetDragging} />",
			"<FleetChatsAhead />",
			"entries={fleetSidebarCards([",
			"useProjectNumbers(\n\t\tcleanView?.groups ?? hostFilteredGroups,",
			"isProjectsHeaderShown={isProjectsHeaderShown}",
			"onContextMenuCapture={enterClickedRow}",
			"filedAsking(sidebarRows.groups)",
			"useProjectJump(\n\t\tcleanView?.groups ?? displayedGroups,",
			"useCleanView({",
			"useHeldValue(goneIds, isFleetHeld)",
			"fleetShownRows(\n\t\t\t\t\t\t\tcleanView?.onScreen ?? sortedGroups,",
			"useDashboardSidebarShortcuts(\n\t\tcleanView?.onScreen ?? sortedGroups,",
			"<FleetCleanList",
			"shownIds: shownWorkspaceIds,",
			"askingIds,\n\t\t\tgoneIds,",
			"new Set(openedFolderIds),",
			'<div className="h-1" />\n\t\t\t\t\t\t\t\t\t\t\t\t\t\t<FleetGlideList>',
			"{workspaceList}\n\t\t\t\t\t\t\t\t\t\t\t\t\t\t</FleetGlideList>\n\t\t\t\t\t\t\t\t\t\t\t\t\t\t<FleetPinnedHeaders",
			"<FleetGlideList>{workspaceList}</FleetGlideList>",
		],
	],
	[
		`${SIDEBAR}/components/DashboardSidebarWorkspaceItem/DashboardSidebarWorkspaceItem.tsx`,
		["useLeavingNow()?.spots", "<FleetLeavingRow workspaceId={id}>"],
	],
	[
		`${SIDEBAR}/hooks/useDashboardSidebarShortcuts/useDashboardSidebarShortcuts.ts`,
		["pickRowStep(", "rowPlaceOf(currentWorkspaceId)", ".setLanes("],
	],
	[
		`${SIDEBAR}/utils/collectSelectableWorkspaceIds/collectSelectableWorkspaceIds.ts`,
		["!fleetFoldsRow("],
	],
	[
		`${SIDEBAR}/components/DashboardSidebarProjectSection/components/DashboardSidebarExpandedProjectContent/DashboardSidebarExpandedProjectContent.tsx`,
		["w-full items-center pl-10 text-left", 'data-fleet-glide=""'],
	],
	[
		"../../../commandPalette/ui/WorkspaceList/components/WorkspaceSwitcherRow/WorkspaceSwitcherRow.tsx",
		[
			"<FleetMarkedFace",
			"text={rest}",
			"<FleetMacMark",
			"<FleetRowEnd",
			"data-fleet-number={hasKey ? number : undefined}",
		],
	],
	["../../../commandPalette/ui/KeyCaps/KeyCaps.tsx", ["<FleetKeys"]],
	[
		"../../../commandPalette/ui/CommandListView/CommandListView.tsx",
		["useFleetSearch(", 'part="named"', 'part="rest"'],
	],
	[
		"../../../commandPalette/ui/CommandPalette/CommandPalette.tsx",
		[
			"<FleetLauncherGround",
			"LAUNCHER_SHEET_CLASS",
			"<FleetSheetGlass",
			"data-fleet-number=",
		],
	],
	[
		"../../../commandPalette/ui/WorkspaceList/components/WorkspaceSwitcherRow/components/WorkspaceSwitcherRowState/WorkspaceSwitcherRowState.tsx",
		["<FleetStageIcon"],
	],
	[
		"../../../commandPalette/ui/WorkspaceList/utils/bucketWorkspaces/bucketWorkspaces.ts",
		["splitTag(workspace.name)"],
	],
	[
		"../../../commandPalette/modules/index.ts",
		["registerProvider(fleetProvider),"],
	],
	[
		"../../../hotkeys/registry.ts",
		["PREV_PROJECT: {", "NEXT_PROJECT: {", 'mac: "meta+end",'],
	],
	[
		`${SIDEBAR}/components/DashboardSidebarLanesView/DashboardSidebarLanesView.tsx`,
		[
			"<FleetProjectTiers",
			"sessionChildren={sessionChildren}\n\t\t\t\t\tisCollapsed",
			"<DashboardSidebarUngroupedDropTarget disabled={false}>",
			"fleetOverlay={!hasProjectsHeader}",
			"{hasProjectsHeader && (",
		],
	],
	[
		`${SIDEBAR}/components/DashboardSidebarProjectSection/components/DashboardSidebarProjectContextMenu/DashboardSidebarProjectContextMenu.tsx`,
		[
			"<FleetTierMenuItems",
			"useAfterMenu(onNewWorkspace)",
			"onSelect={newWorkspace.onSelect}",
			"if (!newWorkspace.onCloseAutoFocus()) event.preventDefault();",
		],
	],
	[
		`${SIDEBAR}/components/SortableProjectWrapper/SortableProjectWrapper.tsx`,
		["data-fleet-project={project.id}"],
	],
	[
		"../hooks/useOptimisticActions/useOptimisticActions.ts",
		["patch.tags ? movedByHand(workspaceId, write) : write", "movedByHand(\n"],
	],
	[
		"../hooks/useDashboardSidebarState/useDashboardSidebarState.ts",
		["leaveInactive(collections, projectId);"],
	],
	[
		`${WORKSPACE}/hooks/usePaneRegistry/components/ChatSession/components/Transcript/components/ToolCallRow/ToolCallRow.tsx`,
		[
			"|| pictures.length > 0;",
			"pictureReads?.prefetch(pictures)",
			"<StepPictureImage",
		],
	],
	[
		`${WORKSPACE}/hooks/usePaneRegistry/components/ChatSession/components/Transcript/utils/galleryImages/galleryImages.ts`,
		["...stepPictures(item as AgentMessage | ToolCall)"],
	],
	[
		`${WORKSPACE}/hooks/usePaneRegistry/components/ChatSession/components/Transcript/hooks/useChatImageSource/useChatImageSource.ts`,
		["useStepPictureBlob(step)"],
	],
	["../../../stores/inline-workspace-ports.ts", ['mode: "topbar",']],
	[
		"../../../stores/workspace-creates/writeWorkspacePaneLayout.ts",
		["leaveInactive(collections, projectId);"],
	],
	[
		"layout.tsx",
		[
			"<FleetGridEntry />",
			"<FleetUpkeep />",
			"<FleetNewWorkspace />",
			"<FleetPriorityKeys workspaceId={currentWorkspaceId} />",
			"<div className={FLEET_SHELL_ROW_CLASS}>",
			"className={FLEET_SIDEBAR_PANEL_CLASS}",
		],
	],
	[
		"components/ContentCard/ContentCard.tsx",
		[
			"className={fleetContentClass(isBare)}",
			'data-fleet-screen={isBare ? undefined : ""}',
			'<RoundedClip squareLeft={false} radiusClassName="">',
			'"--tab-bar-inset": rowHeight,',
		],
	],
	[
		"workspace/$workspaceId/page.tsx",
		[
			"isParadevShell && FLEET_CENTER_CLASS",
			"useFleetFrontTab({",
			"useRunsUnderTitleBar();",
			"hidesTabs={isLoneSession}",
			"<SessionHeadProvider store={store}>",
			"<FleetBarItems",
			"renderTabIcon={renderFleetTabIcon}",
			"useNewTabWhileInUse({",
			"<FleetOpenFooter workspace={workspace} store={store} />",
			"useTabWalk({ ...rightSidebar, ...useRightSidebarHotkeys(rightSidebar) });",
			"onKeyDown={sidebarArrows.onCenterKeyDown}",
			"onLeave={sidebarArrows.leave}",
		],
	],
	[
		"workspace/$workspaceId/hooks/usePaneRegistry/components/BrowserPane/hooks/usePersistentWebview/usePersistentWebview.ts",
		["replayFromPane(paneId, () => replayForwardedKey(key))"],
	],
	[
		"workspace/$workspaceId/hooks/useRightSidebarHotkeys/useRightSidebarHotkeys.ts",
		["return { focusSidebarWhenInteractive };"],
	],
	[
		`${WORKSPACE}/hooks/usePaneRegistry/components/ChatSession/components/ChatLink/ChatLink.tsx`,
		["<FleetSessionLink workspaceId", "<FleetSessionLinkLabel"],
	],
	[
		`${WORKSPACE}/hooks/usePaneRegistry/components/ChatSession/components/MarkdownView/MarkdownView.tsx`,
		["<LinkLinesBlock"],
	],
	[
		`${WORKSPACE}/hooks/usePaneRegistry/components/ChatSession/components/Transcript/components/AgentMessageRow/AgentMessageRow.tsx`,
		["webCards"],
	],
	[
		`${WORKSPACE}/hooks/usePaneRegistry/components/ChatSession/components/Transcript/components/UserMessageRow/UserMessageRow.tsx`,
		["<UserLinkCard", "{...webLink}", "hasTail={!isFollowed}"],
	],
	[
		`${PACKAGES}/host-service/src/trpc/router/link-preview/fetch-link-preview.ts`,
		["readSite(start, deps)", "userAgentFor(url, USER_AGENT)"],
	],
	[
		`${WORKSPACE}/hooks/usePaneRegistry/components/ChatSession/components/Transcript/components/TurnGroupSection/components/ItemRow/ItemRow.tsx`,
		["if (item.kind === FLEET_LINK) return <LinkCardRow id={item.id} />;"],
	],
	["../../../components/PluginIcon/PluginIcon.tsx", ["fleetMarkUrl"]],
	[
		`${WORKSPACE}/hooks/usePaneRegistry/components/AgentTerminalPane/AgentTerminalPane.tsx`,
		["<FleetLivePane ctx={ctx} workspaceId={workspaceId}>"],
	],
	[
		"workspace/$workspaceId/components/PresetsBar/PresetsBar.tsx",
		[
			'className="flex min-w-0 max-w-[clamp(64px,calc(100cqw-560px),40cqw)] items-center',
		],
	],
	[
		"workspace/$workspaceId/components/RightPaneArea/RightPaneArea.tsx",
		[
			"className={isParadevShell ? FLEET_RIGHT_AREA_CLASS : undefined}",
			"useTabsByReply(workspace, store);",
			"foldsTabs",
			"<FleetPageTabDetail",
			"<FleetPageNewDot",
			"<FleetPanelMenu",
			"renderTabIcon={renderFleetTabIcon}",
			"hidesTabs={isLoneNewTab}",
			"onKeyDown={(event) => sidebarKeys(event, onLeave)}",
		],
	],
	[
		"workspace/$workspaceId/components/WorkspaceMoreMenu/WorkspaceMoreMenu.tsx",
		["{renderTopItems?.(openAfterClose)}"],
	],
	[
		`${WORKSPACE}/components/WorkspaceActivityMenu/WorkspaceActivityMenu.tsx`,
		["<FleetAgentsPill", "<FleetChangesPill"],
	],
	[
		"workspace/$workspaceId/components/WorkspaceActivityMenu/components/ActivityPanelAside/ActivityPanelAside.tsx",
		["var(--pane-top-inset"],
	],
	[
		`${WORKSPACE}/hooks/usePaneRegistry/components/TerminalPane/components/TerminalSessionDropdown/TerminalSessionDropdown.tsx`,
		["useOpenPaneMenu(", 'data-pill-anchor=""'],
	],
	[
		`${WORKSPACE}/hooks/usePaneRegistry/components/ChatSession/components/Transcript/Transcript.tsx`,
		[
			"isJoined={joinedKeys.has(row.key)}",
			"pt-[calc(1rem+var(--chat-top-inset,var(--pane-top-inset,0px)))]",
			"mt-[var(--chat-top-inset,var(--pane-top-inset,0px))]",
			"[mask-image:var(--chat-top-mask,none)] [mask-composite:intersect]",
		],
	],
	[
		`${WORKSPACE}/hooks/usePaneRegistry/components/ChatSession/components/Transcript/components/ToolContentList/components/DiffContent/components/DiffCardHeader/DiffCardHeader.tsx`,
		["bg-background py-1.5 pr-2 pl-3 text-xs"],
	],
	[
		`${WORKSPACE}/hooks/usePaneRegistry/components/FilePane/registry/views/ImageView/ImageView.tsx`,
		["bg-background px-2 py-0.5 font-mono text-muted-foreground text-xs"],
	],
	[
		`${WORKSPACE}/hooks/usePaneRegistry/components/MobilePane/components/DeviceView/components/ScreenshotStrip/ScreenshotStrip.tsx`,
		["bg-popover p-1.5 shadow-md"],
	],
	[
		`${WORKSPACE}/hooks/usePaneRegistry/components/ChatSession/components/Transcript/components/TranscriptFindBar/TranscriptFindBar.tsx`,
		["top-[calc(0.25rem+var(--pane-top-inset,0px))]"],
	],
	[
		`${PACKAGES}/panes/src/react/components/Workspace/Workspace.tsx`,
		["<FleetPillTabBar"],
	],
	[
		`${PACKAGES}/panes/src/react/components/Workspace/components/Tab/components/Pane/Pane.tsx`,
		['"--pane-top-inset"'],
	],
	[
		`${PACKAGES}/panes/src/react/components/Workspace/components/Tab/Tab.tsx`,
		["pt-[var(--tab-bar-inset,0px)]"],
	],
	[
		`${SIDEBAR}/components/SortableSidebarLane/SortableSidebarLane.tsx`,
		["fleetLaneClass(lane, isLast)"],
	],
	[
		"../../../../lib/trpc/routers/window.ts",
		[
			"getFleetHosts: publicProcedure.query(() => drawFleetHosts())",
			"getFleetPeople: publicProcedure.query(() => readFleetPeople())",
			"getFleetSaid: publicProcedure",
			"onFleetRules: publicProcedure.subscription(",
			"onFleetTypes: publicProcedure.subscription(",
			"onFleetRanks: publicProcedure.subscription(",
			"onFleetWrote: publicProcedure.subscription(",
			"onFleetPages: publicProcedure.subscription(",
			"onFleetLoads: publicProcedure.subscription(",
			"onFleetRelaunch: publicProcedure.subscription(",
			"askFleetRelaunch: publicProcedure.mutation(",
			"onFleetWords: publicProcedure.subscription(",
			"claimFleetPage: publicProcedure",
			"releaseFleetPage: publicProcedure",
			"reportFleetShown: publicProcedure",
			"noteFleetUnsent: publicProcedure",
			".mutation(({ input }) => setFleetPriority(input))",
			".mutation(({ input }) => askFleetLaunch(input))",
		],
	],
	[
		"components/WorkspaceMenuItems/WorkspaceMenuItems.tsx",
		[
			"<FleetPrioritySub",
			"<FleetMoveSub",
			"<FleetMergeSub",
			'useHotkeyDisplay("FLEET_RENAME")',
			'directions={["to-cloud"]}',
			"{(state.isPinned || state.isCloudWorkspace) && (",
		],
	],
	[
		`${SIDEBAR}/components/DashboardSidebarWorkspaceItem/hooks/useDashboardSidebarWorkspaceItemActions/useDashboardSidebarWorkspaceItemActions.ts`,
		["editableName(workspaceName)", "renamedTo(workspaceName, renameValue)"],
	],
	[
		"../../../screens/main/components/WorkspaceSidebar/RenameInput/RenameInput.tsx",
		["if (!focusAtOnce) return;"],
	],
	[
		"../../../hotkeys/registry.ts",
		[
			"FLEET_URGENT: {",
			"FLEET_HIGH: {",
			"FLEET_PINNED: {",
			"FLEET_RENAME: {",
			"FLEET_CLEAN: {",
			"FLEET_CLEAN_REST: {",
			"FLEET_SEND_PAGE: {",
		],
	],
	[
		`${SIDEBAR}/hooks/useNavigateAwayFromWorkspace/useNavigateAwayFromWorkspace.ts`,
		["pickCopyAfterClose(", "pickAfterClose(shownRows, workspaceId, canOpen)"],
	],
	[
		"../../../hotkeys/utils/forwardedHotkeys.ts",
		[
			'"FLEET_URGENT",',
			'"FLEET_RENAME",',
			'"FLEET_CLEAN",',
			'"FLEET_CLEAN_REST",',
			'"JUMP_TO_WORKSPACE_1",',
			"noteCommand(key.meta);",
			"...gridForwardedChords()]",
			"(isInPrivatePage() && getPageChords().includes(chord))",
		],
	],
	[
		"../hooks/useForwardedHotkeys/useForwardedHotkeys.ts",
		["useGridShownStore.subscribe(push),", "pageChords: getPageChords(),"],
	],
	[
		"../../../../main/lib/browser/browser-manager.ts",
		["this.commandKey(input)", "isPrivatePage(frame.url)"],
	],
	[
		"../../../../lib/trpc/routers/browser/browser.ts",
		["setForwardableChords(input.chords, input.pageChords)"],
	],
	[
		"components/TitleBar/TitleBar.tsx",
		[
			"useFleetGlass();",
			"useFleetRows();",
			"isOverContent ? undefined : FLEET_SCREEN_CLASS",
			"<FleetBrand isPill={isListPanelCollapsed && isOverContent} />",
			"<FleetMenu hasView={!isListPanelCollapsed} />",
			"<FleetGridButton />",
			"<FleetRelaunchButton />",
			"const ROW_HEIGHT = FLEET_TITLE_BAR_HEIGHT;",
			'"relative h-[34px] shrink-0"',
			"isListPanelCollapsed ? ground : FLEET_SIDEBAR_HEAD_CLASS",
		],
	],
	// What is clear at Max translucency, and what stays solid there.
	["pull-requests/layout.tsx", ["bg-[var(--fleet-inner-ground)]"]],
	[
		"../../../lib/pierreTree/createPierreTreeStyle.ts",
		["COVER_CSS}\n`;", '"--trees-bg-override": "var(--fleet-inner-ground)"'],
	],
	[
		"../settings/layout.tsx",
		["useFleetGlass();", 'data-fleet-screen=""', "FLEET_SCREEN_CLASS,"],
	],
	[
		"../settings/components/SettingsSidebar/SettingsSidebar.tsx",
		["bg-[var(--fleet-sidebar-ground)]"],
	],
	[
		`${WORKSPACE}/components/WorkspaceSidebar/WorkspaceSidebar.tsx`,
		["bg-[var(--fleet-inner-ground)]"],
	],
	[
		`${WORKSPACE}/components/WorkspaceSidebar/components/FilesTab/FilesTab.tsx`,
		["bg-[var(--fleet-inner-ground)]"],
	],
	[
		`${WORKSPACE}/hooks/usePaneRegistry/components/TerminalPane/TerminalPane.tsx`,
		[
			'isChat ? "chat-over-strip" : "bg-[var(--fleet-solid-ground)]"',
			'isCovered && "invisible",',
		],
	],
	[
		"../../../../main/windows/main.ts",
		[
			"trafficLightPosition: FLEET_LIGHTS_AT }",
			"watchFleetLights(window,",
			"(url) => pageAddress(url) !== null,",
		],
	],
	[
		"../components/DashboardNewWorkspaceModal/components/DashboardNewWorkspaceForm/components/DevicePicker/DevicePicker.tsx",
		[
			"{fleetPill?.icon ||",
			"? fleetPill.load",
			"<TooltipTrigger asChild onFocus={(event) => event.preventDefault()}>",
			"{fleetPill.title}",
		],
	],
	[
		`${NEW_SESSION}/NewWorkspaceScreen.tsx`,
		[
			"flex-col overflow-y-auto bg-[var(--fleet-inner-ground)]",
			"items-center overflow-y-auto bg-[var(--fleet-inner-ground)]",
			"iconUrl: resolveProjectIconUrl(project),",
			"const fleetMentions = useFleetProjectMentions(",
			"const isPromptEmpty = !promptText(draft.promptDraft).trim();",
			"fleetMentions={fleetMentions}",
			"const fleetOverlay = useFleetOverlay();",
			"useNewWorkspaceOverlayStore.getState().clearHost();",
			"if (fleetOverlay) {",
			"<FleetWorkspaceOptions",
			"useFleetKeepDraft(resetKey, updateDraft)",
			"onDraftChange={fleetKeepDraft}",
			"if (fleetPickedHost(next)) return;\n\t\t\tsetLastHostId(next);",
			"const hostId = useFleetLaunchHost(upstreamHostId);",
			"\t\t\tfleetPickedProject();\n",
			"const fleetLaunch = useFleetLaunchRules({",
			"ref={fleetLaunch.composer}",
			"{fleetLaunch.chip}",
			"fleetPill={fleetMacPill}",
			"{fleetLaunch.list}",
			"allowEmptySubmit\n\t\t\t\t\tkeysOnly",
			"commands={fleetCommands}",
			"...(isCloudHost ? [] : fleetPriorityCommands),",
			"{fleetPriorityPill}",
			"forgetFleetPick();",
			"if (fleetModelPick.waiting) return",
		],
	],
	[
		"../components/DashboardNewWorkspaceModal/components/DashboardNewWorkspaceForm/PromptGroup/hooks/useSubmitWorkspace/useSubmitWorkspace.ts",
		[
			"const prompt = promptText(draft.promptDraft);",
			"fleetStayPut.cloudStarted(",
			"useFleetStayPut(isSubmitting)",
			"if (fleetStayPut?.abandoned()) return false;\n\t\t\t\t\tawait createCloudWorkspace(",
			"if (fleetStayPut?.abandoned()) return false;\n\n\t\t\t// PR path",
			"fleetStayPut?.cloudReady(",
			"fleetStayPut?.cloudFailed(",
			"if (!fleetStayPut) {",
			"fleetMarkNew(outcome.workspaceId, draft.fleetPriority);",
			"fleetStayPut?.started(isSession ? null : projectId, {\n\t\t\t\thostId,",
		],
	],
	[
		"../../../hooks/useOpenNewWorkspace/useOpenNewWorkspace.ts",
		[
			"openFleetNewWorkspace({\n",
			"if (openFleetNewWorkspace({ session: true })) return;",
		],
	],
	[
		"../components/AgentComposer/AgentComposer.tsx",
		["return fleetMentions ? fleetMentions(all) : all;"],
	],
	[
		"../components/EnvironmentView/components/EnvironmentProjectLinks/EnvironmentProjectLinks.tsx",
		["iconUrl={resolveProjectIconUrl(project)}"],
	],
	[
		`${PROMPT_INPUT}/types.ts`,
		["solo?: boolean;", "keysOnly?: boolean;", "startDictation(): void;"],
	],
	[
		`${PROMPT_INPUT}/components/ComposerBody/ComposerBody.tsx`,
		[
			"!activeProviders.some((provider) => provider.solo)",
			"{!keysOnly && (",
			"keysOnly && !pending ? null : (",
			"dictation && !keysOnly && (",
			"startDictationRef.current = startDictation;",
			"root.focus({ preventScroll: true });",
		],
	],
	// Speed: one shared project fan-out, and rows that read the workspace list
	// without re-rendering on every change.
	[
		"../providers/HostWorkspacesProvider/HostWorkspacesProvider.tsx",
		[
			"<HostWorkspacesStoreProvider value={value}>",
			"<HostProjectsProvider>{children}</HostProjectsProvider>",
		],
	],
	[
		"../../../hooks/host-projects/useHostProjects/useHostProjects.ts",
		["return shared ?? useHostProjectsSource();"],
	],
	[
		"../../../hooks/host-projects/useHostProjects/useHostProjects.utils.ts",
		["snapshotMemory.set(key, rows);"],
	],
	[
		"../../../hooks/host-workspaces/useHostWorkspaces/useHostWorkspaces.utils.ts",
		["items.push(stableHostWorkspaceItem(row, result.reachable));"],
	],
	[
		"../hooks/useOptimisticActions/useOptimisticActions.ts",
		["const readHostWorkspaces = useHostWorkspacesReader();"],
	],
	[
		"../../../hooks/host-service/useWorkspaceHostUrl/useWorkspaceHostUrl.ts",
		["const matchKey = useHostWorkspacesSelector("],
	],
	[
		"../../../stores/workspace-creates/useWorkspaceCreates.ts",
		[
			"useHostWorkspacesSelector((value) => value.cache)",
			"useRecentSessionsStore.getState().remember(workspaceId);",
		],
	],
	[
		`${SIDEBAR}/components/DashboardSidebarProjectSection/hooks/useDashboardSidebarProjectSectionActions/useDashboardSidebarProjectSectionActions.ts`,
		["} = useDashboardSidebarActions();", "useHostWorkspacesReader()"],
	],
	// The user's message puts the session first in Recent.
	[
		"../../../hooks/host-service/useSendToTerminalAgent/useSendToTerminalAgent.ts",
		[
			"if (submit) useRecentSessionsStore.getState().remember(workspaceId);",
			".answering(workspaceId, terminalId);",
		],
	],
	[
		`${WORKSPACE}/hooks/usePaneRegistry/components/ChatPane/components/AcpChatPane/AcpChatPane.tsx`,
		["useRecentSessionsStore.getState().remember(workspaceId);"],
	],
	// A workspace is called empty only once its host has listed its sessions.
	[
		`${WORKSPACE}/hooks/useHostPendingCloudLaunch/utils/canShowEmptyLayout/canShowEmptyLayout.ts`,
		[": sessionsListed;"],
	],
	[
		`${WORKSPACE}/page.tsx`,
		["const { sessionsListed } = ", "<WorkspaceWaitingState />"],
	],
	// A home Mac refuses relayed calls from a rented one and logs the terminals relayed calls start.
	[
		`${PACKAGES}/host-service/src/app.ts`,
		['app.use("*", guardRelayedCalls(options.fleetRelayedCalls));'],
	],
	[
		`${PACKAGES}/host-service/src/terminal/terminal.ts`,
		["});\n\t\t\t\tnoteRelayedTerminalCreate(); // Fleet"],
	],
	// A pane knows its agent at once, so its chat doesn't wait for a second answer from the Mac.
	[
		"../../../hooks/host-service/useTerminalAgentBindings/useTerminalAgentBindings.ts",
		["electronQueryClient.getQueryData<TerminalAgentBindings>(queryKey)"],
	],
	[
		`${WORKSPACE}/hooks/usePaneRegistry/components/TerminalPane/TerminalPane.tsx`,
		[
			"useFleetTerminalWsUrl(terminalId)",
			"pt-[calc(0.5rem+var(--pane-top-inset,0px))]",
			// A pane on its saved copy opens no socket and takes no drops or keys.
			"const held = useHeldPane();",
			"{ held: heldRef.current },",
			"if (held) return;\n\t\tterminalRuntimeRegistry.connect(",
			"if (!isRemoteHost || held) return;",
			// A file can't wait for its Mac, so a drop there says so.
			'if (connectionState === "closed" || held || isLateFile) {',
			"notConnectedToast(fleetHost?.name);",
			"{!held && (\n\t\t\t\t\t<TerminalAgentAutoResume",
			"{!held && (\n\t\t\t\t<FleetSuggestionStrip",
			// A pane the user comes back to focuses the suggested answer the user was editing.
			"if (isRichInputOpen) return;\n\t\tif (suggestionFieldRef.current) return suggestionFieldRef.current.focus();\n\t\tterminalRuntimeRegistry",
			// The agent as a chat: it covers the terminal, takes the keys, and has the one message box.
			"const isChat = useShowsChat({",
			"if (isChat) return chatFocusRef.current?.();",
			"{isChat && chatAgent && (",
			// What the user drops on it is for that box, never for the terminal under it.
			"onDrop={handleDrop}\n\t\t\t{...(isChat && chatDrops)}",
			"isDropping={isDropping}",
			"dragCounterRef.current = 0;\n\t\tsetIsDropActive(false);\n\t}, [isChat]);",
			"{!isChat && (\n\t\t\t\t<TerminalRichInput",
			"if (isRichInputOpen) return;\n\t\tif (suggestionFieldRef.current) return suggestionFieldRef.current.focus();\n\n\t\tterminalRuntimeRegistry",
			"fieldRef={suggestionFieldRef}",
			"typeAnswer={typeAnswer}",
			"onField={setChatField}",
			"chatField={chatField}",
		],
	],
	// The chat's box takes the recommendation while it's empty and nothing it sent is on its way.
	[
		`${WORKSPACE}/hooks/usePaneRegistry/components/TerminalPane/components/TerminalRichInput/TerminalRichInput.tsx`,
		[
			"ref={chat?.onField}",
			"} else onTextEdge(e);",
			'if (chat) noteUnsent("files", startedAt, error);',
			"const settle = sendingDraft(terminalId);",
			"draftOf(props.terminalId)",
			"names={names}",
		],
	],
	// "@" lists projects, Macs, models and people, never files.
	[
		`${WORKSPACE}/hooks/usePaneRegistry/components/TerminalPane/components/TerminalRichInput/components/TiptapPromptEditor/TiptapPromptEditor.tsx`,
		[
			"<FleetNameMenu",
			"FleetNameNode,",
			"if (isMentionOpenRef.current) return false;",
		],
	],
	[
		`${WORKSPACE}/hooks/usePaneRegistry/components/TerminalPane/hooks/useTerminalInterruptClear/useTerminalInterruptClear.ts`,
		["terminalRuntimeRegistry.getSavedCopy(terminalId, terminalInstanceId)"],
	],
	// One pill says that a Mac doesn't answer, for its terminals too.
	[
		`${WORKSPACE}/components/HostConnectionPill/components/ConnectionPill/ConnectionPill.tsx`,
		["offlineMark = null,", "retryLabel ??", "wraps = false,"],
	],
	[
		`${WORKSPACE}/components/HostConnectionPill/HostConnectionPill.tsx`,
		[
			"useFleetConnectionNotice({",
			"note={fleet.note}",
			"offlineMark={",
			"data-fleet-gone-veil",
			'import "./gone-veil.css"',
			"useFleetRecovery({",
			"<FleetRecoverPill",
			"recovery.onRetry();",
		],
	],
	[
		`${WORKSPACE}/hooks/usePaneRegistry/components/TerminalPane/components/TerminalPaneHeaderExtras/TerminalPaneHeaderExtras.tsx`,
		["Fleet: FleetAgentsPill lists the subagents"],
	],
	[
		`${WORKSPACE}/hooks/usePaneRegistry/components/TerminalPane/components/TerminalPaneHeaderExtras/components/TerminalConnectionIndicator/TerminalConnectionIndicator.tsx`,
		["host.isDegraded || isInPill"],
	],
	[
		"workspace/hooks/useHostReachability/useHostReachability.ts",
		["isHostOffline: isDown && status.probe?.status === 503"],
	],
	// The saved copy: shown while held, and its age is when it was last current.
	[
		`${TERMINAL}/terminal-runtime-registry.ts`,
		[
			"this.hold(entry);",
			"if (entry.held) this.endHold(entry);",
			"setCursorStill(entry.runtime, copy !== null)",
			"this.dropHeld(entry);",
			"this.watchLink(entry);",
			"if (entry.typed || entry.unsent || entry.transport._heldKeys) continue;",
			"if (entry.held || entry.copy) continue;",
			"(entry) => entry.runtime !== null && !entry.held,",
			"this.saveAfterLeaving(entry);",
			"!this.saveCopy(entry)",
			"if (awaitsHistory(entry)) continue;",
			"savedCopies.peek(terminalId)",
			"if (entry.keepsNoKeys) return;",
		],
	],
	[
		`${TERMINAL}/terminal-ws-transport.ts`,
		[
			"transport._catchUp?.output(transport._replayBytesLeft);",
			"transport._catchUp?.attached();",
			"transport._catchUp?.synced(message.mode, transport._replayBytesLeft);",
			"transport._catchUp?.sized();",
			'if (message.mode === "reanchor") transport._screenProven = false;',
			"transport._historyIn = true;",
			"transport._catchUp?.closed();",
			"transport._currentAt = transport._lastInboundAt;",
			"transport._outputCount++;",
			"transport._onInputToCopy(data, isTyped);",
			"if (inDoubt) transport._onInputInDoubt?.(inDoubt);",
		],
	],
	[
		`${TERMINAL}/terminal-runtime.ts`,
		[
			"appearance.cursorBlink && !runtime.cursorStill",
			"savedCopies.save(runtime.terminalId, {",
			"savedCopies.remove(terminalId);",
			"initialCols: cols,",
			"returnReaderTo(terminal, targetY);",
		],
	],
	[
		"../../../../lib/trpc/routers/index.ts",
		["savedCopies: createSavedCopiesRouter(),"],
	],
	[
		"../../../../main/index.ts",
		["void saveCopiesForQuit().finally(() => app.exit(code)),"],
	],
	["../../../index.tsx", ["() => terminalRuntimeRegistry.unsavedTerminals(),"]],
	// Which agent started which: the header is read once, and each launch path records it.
	[
		`${PACKAGES}/host-service/src/app.ts`,
		[
			'app.use("*", readStartedBy);',
			"startAgentLineage({",
			"terminalTitles: listTerminalSessions,",
			"stopAgentLineage();",
		],
	],
	[
		`${PACKAGES}/host-service/src/trpc/router/router.ts`,
		["fleetLineage: fleetLineageRouter,"],
	],
	[
		`${PACKAGES}/host-service/src/trpc/router/agents/agents.ts`,
		["recordStartedBy(ctx, input.workspaceId, result);"],
	],
	[
		`${PACKAGES}/host-service/src/trpc/router/workspace-creation/shared/dispatch-agents.ts`,
		["recordStartedBy(ctx, workspaceId, result);"],
	],
	[
		`${PACKAGES}/host-service/src/trpc/router/sessions/sessions.ts`,
		["onStarted: (chat) => recordStartedBy(ctx, input.workspaceId, chat),"],
	],
	[
		`${PACKAGES}/cli/src/lib/host-target/resolveHostTarget.ts`,
		["...(await startedByHeader(opList, options.organizationId)),"],
	],
];

/**
 * Upstream code the fork's tab upkeep leans on without touching
 *. A merge that
 * changes one of these fails here, so the fork's rules get a look before it
 * ships.
 */
const LEANS_ON: ReadonlyArray<readonly [string, readonly string[]]> = [
	// Upstream adds a tab for a live terminal with none.
	[`${WORKSPACE}/page.tsx`, ["useReconcileAgentTabs({"]],
	[
		`${RECONCILE}/utils/reconcileAgentTabs/reconcileAgentTabs.ts`,
		["tabsToAdd"],
	],
	// The front-tab pick waits for this query to run once after the open.
	[
		`${RECONCILE}/useReconcileAgentTabs.ts`,
		['["chat-v3", hostUrl, "agentTabs", workspaceId]'],
	],
	// The list means live, and one listener hears every workspace.
	[
		`${PACKAGES}/host-service/src/trpc/router/terminal/terminal.ts`,
		["sessions: await listLiveTerminalSessions("],
	],
	[
		`${PACKAGES}/workspace-client/src/lib/eventBus.ts`,
		['entry.workspaceId !== "*"'],
	],
	// Decisions 1 and 7. A close in an open workspace replaces the layout,
	// which only releases the terminal; a store close would end it.
	[
		"../utils/runPaneLayoutOp/runPaneLayoutOp.ts",
		[
			"export function runPaneLayoutOp(",
			"mounted.getState().replaceState(next);",
		],
	],
	// Q3: ParaDev's resume lives inside TerminalPane, so a held pane skips it.
	[
		`${WORKSPACE}/hooks/usePaneRegistry/components/TerminalPane/TerminalPane.tsx`,
		["<TerminalAgentAutoResume"],
	],
	// The launch rules attach screenshots through the composer's handle, without
	// moving the caret, and tell the launcher the id the create is made with.
	[
		`${PROMPT_INPUT}/types.ts`,
		[
			"restoreDraft(draft: ComposerDraft): void;",
			"ref?: Ref<PromptInputHandle>;",
		],
	],
	[
		`${PROMPT_INPUT}/components/ComposerBody/ComposerBody.tsx`,
		["addAttachments(restored.attachments);"],
	],
	[
		"../components/DashboardNewWorkspaceModal/components/DashboardNewWorkspaceForm/PromptGroup/hooks/useSubmitWorkspace/useSubmitWorkspace.ts",
		["const workspaceId = crypto.randomUUID();"],
	],
	// The opener's host is saved before the launch rules settle, so it isn't a pick.
	[
		`${NEW_SESSION}/hooks/useConsumeHostIntent/useConsumeHostIntent.ts`,
		["saveHost(intentHostId);\n\t\tclearIntent();"],
	],
];

describe("upstream code the fork leans on", () => {
	test.each(LEANS_ON)("%s", (file, needles) => {
		const source = readFileSync(join(DASHBOARD, file), "utf8");
		for (const needle of needles) expect(source).toContain(needle);
	});
});

describe("the fork's touch points in upstream files", () => {
	test.each(TOUCHPOINTS)("%s", (file, needles) => {
		const source = readFileSync(join(DASHBOARD, file), "utf8");
		for (const needle of needles) expect(source).toContain(needle);
	});

	test("the hidden-projects popup stays out of the sidebar", () => {
		const source = readFileSync(
			join(
				DASHBOARD,
				`${SIDEBAR}/components/DashboardSidebarLanesView/DashboardSidebarLanesView.tsx`,
			),
			"utf8",
		);
		expect(source).not.toContain("<DashboardSidebarHiddenProjects");
	});

	// Folders draw no left line.
	test.each([
		"SortableSectionHeader/SortableSectionHeader.tsx",
		"SidebarDragOverlay/SidebarDragOverlay.tsx",
	])("%s has no gray line at the left of a folder", (file) => {
		const source = readFileSync(
			join(DASHBOARD, `${SIDEBAR}/components/${file}`),
			"utf8",
		);
		expect(source).not.toContain("inset 2px 0 var(--color-border)");
	});

	test("only the tab walk answers the previous and next tab keys", () => {
		const source = readFileSync(
			join(
				DASHBOARD,
				`${WORKSPACE}/hooks/useWorkspaceHotkeys/useWorkspaceHotkeys.ts`,
			),
			"utf8",
		);
		expect(source).not.toMatch(/useHotkey\("(PREV|NEXT)_TAB"/);
	});

	// Over the window's glass a live blur can miss a frame and flash the desktop.
	test.each([
		`${PACKAGES}/chat-ui/src/components/ScrollToBottomButton/ScrollToBottomButton.tsx`,
		`${SIDEBAR}/components/DashboardSidebarBulkActions/DashboardSidebarBulkActions.tsx`,
		"workspaces/components/WorkspacesList/WorkspacesList.tsx",
		"../settings/components/SearchResultsBanner/SearchResultsBanner.tsx",
	])("%s blurs nothing behind it", (file) => {
		const source = readFileSync(join(DASHBOARD, file), "utf8");
		expect(source).not.toContain("backdrop-blur");
	});

	test("the rail stays out of the layout", () => {
		const source = readFileSync(join(DASHBOARD, "layout.tsx"), "utf8");
		expect(source).not.toContain("<NavigationRail");
	});
});
