import {
	type ContextMenuActionConfig,
	type PaneActionConfig,
	type PaneRegistry,
	type Tab,
	Workspace,
	type WorkspaceInteractionState,
	type WorkspaceStore,
} from "@superset/panes";
import {
	type ReactNode,
	useCallback,
	useEffect,
	useMemo,
	useState,
} from "react";
import { useParadevShell } from "renderer/hooks/useParadevShell";
import { reportRendererError } from "renderer/lib/report-renderer-error";
import { WindowChrome } from "renderer/routes/_authenticated/_dashboard/components/WindowChrome";
import { sidebarKeys } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useSidebarArrows";
import { FLEET_RIGHT_AREA_CLASS } from "renderer/routes/_authenticated/_dashboard/fleet/utils/flatShell";
import { pageTabsOf } from "renderer/routes/_authenticated/_dashboard/fleet/utils/newestPage";
import { openPaneMenu } from "renderer/routes/_authenticated/_dashboard/fleet/utils/openPaneMenu";
import { noteTouched } from "renderer/routes/_authenticated/_dashboard/fleet/utils/pageTouches";
import {
	titleBarTabBarProps,
	useTitleBarSideSlot,
} from "renderer/routes/_authenticated/_dashboard/providers/TitleBarSlotsProvider";
import { useWorkspace } from "renderer/routes/_authenticated/_dashboard/workspace/providers/WorkspaceProvider";
import { useStore } from "zustand";
import type { StoreApi } from "zustand/vanilla";
import { useNewTabLists } from "../../hooks/useNewTabLists";
import { FleetPageNewDot } from "../../hooks/usePaneRegistry/components/FleetPageNewDot";
import { FleetPageTabDetail } from "../../hooks/usePaneRegistry/components/FleetPageTabDetail";
import { renderFleetTabIcon } from "../../hooks/usePaneRegistry/components/FleetPageTabIcon";
import { FleetPageWaitingDot } from "../../hooks/usePaneRegistry/components/FleetPageWaitingDot";
import type { PaneViewerData } from "../../types";
import { renderTabStatus } from "../NotificationStatusIndicator";
import { isNewTab, NEW_TAB_PANE } from "../RightPaneNewTab";
import { FleetPanelMenu } from "./components/FleetPanelMenu";
import { PagesBehind } from "./components/PagesBehind";
import { PullRequestCountsPrefetch } from "./components/PullRequestCountsPrefetch";
import { useKeyboardOnPane } from "./hooks/useKeyboardOnPane";
import { usePagePreload } from "./hooks/usePagePreload";
import { usePagesBehind } from "./hooks/usePagesBehind";
import { useTabsByReply } from "./hooks/useTabsByReply";
import {
	withNewTabSplitButton,
	withNewTabSplitMenu,
} from "./utils/withNewTabSplits";

const RIGHT_PANE_KEPT_TABS = 2;

function isPreviewTab(tab: Tab<PaneViewerData>): boolean {
	const panes = Object.values(tab.panes);
	return panes.length === 1 && panes[0]?.kind === "file" && !panes[0].pinned;
}

/** The panel opened with nothing in it shows its tools, with no tab for them. */
function isLoneNewTab(tabs: Tab<PaneViewerData>[]): boolean {
	return tabs.length === 1 && tabs.every(isNewTab);
}

interface RightPaneAreaProps {
	store: StoreApi<WorkspaceStore<PaneViewerData>>;
	registry: PaneRegistry<PaneViewerData>;
	paneActions: PaneActionConfig<PaneViewerData>[];
	contextMenuActions: ContextMenuActionConfig<PaneViewerData>[];
	onBeforeCloseTab: (tab: Tab<PaneViewerData>) => boolean | Promise<boolean>;
	onInteractionStateChange?: (state: WorkspaceInteractionState) => void;
	/** After the panel's menu, such as the window's buttons on Windows. */
	barEnd?: ReactNode;
	onHide: () => void;
	isFullScreen: boolean;
	onToggleFullScreen: () => void;
	isFocused: boolean;
	/** Gives the keyboard back to the main area. */
	onLeave: () => boolean;
}

export function RightPaneArea({
	store,
	registry,
	paneActions,
	contextMenuActions,
	onBeforeCloseTab,
	onInteractionStateChange,
	barEnd,
	onHide,
	isFullScreen,
	onToggleFullScreen,
	isFocused,
	onLeave,
}: RightPaneAreaProps) {
	const { workspace } = useWorkspace();
	// Keeps the New Tab's lists cached and fresh while the workspace is open.
	const { pullRequests } = useNewTabLists(workspace.id);
	const preloadTabIds = usePagePreload(store);
	const rightPaneActions = useMemo(
		() => withNewTabSplitButton(paneActions),
		[paneActions],
	);
	const rightContextMenuActions = useMemo(
		() => withNewTabSplitMenu(contextMenuActions),
		[contextMenuActions],
	);
	useEffect(() => {
		if (!isFullScreen) return;
		const active = store.getState().getActivePane();
		if (active) store.getState().focusPane(active.pane.id);
	}, [isFullScreen, store]);
	// The slide's outer box is the one that shrinks to nothing when the pane
	// closes; the pane inside keeps its width and only turns invisible.
	const [paneBox, setPaneBox] = useState<HTMLElement | null>(null);
	const measurePaneBox = useCallback((node: HTMLDivElement | null) => {
		setPaneBox(node?.closest<HTMLElement>("[data-sidebar-slide]") ?? null);
	}, []);
	const titleBarSideSlot = useTitleBarSideSlot(paneBox);
	const isParadevShell = useParadevShell();
	const activeTabId = useStore(store, (state) => state.activeTabId);
	const waitingPage = useTabsByReply(workspace, store);
	const behindSince = usePagesBehind(
		useStore(store, ({ tabs }) => pageTabsOf(tabs).length > 0),
	);
	const { isKeyboardOnPane, ...keyboardHandlers } = useKeyboardOnPane(store);
	const touched = () => noteTouched(workspace.id);

	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: it only hears the keys of the panes in it
		<div
			className="contents"
			data-pane-area="right"
			data-keyboard-on-pane={isKeyboardOnPane || undefined}
			ref={measurePaneBox}
			onWheelCapture={touched}
			onPointerDownCapture={touched}
			onKeyDownCapture={touched}
			onKeyDown={(event) => sidebarKeys(event, onLeave)}
			{...keyboardHandlers}
		>
			{pullRequests.map((pr) => (
				<PullRequestCountsPrefetch key={pr.url} pullRequest={pr.ref} />
			))}
			<Workspace<PaneViewerData>
				{...titleBarTabBarProps(titleBarSideSlot, {
					paneArea: "right",
					isKeyboardOnPane,
				})}
				appearance={isParadevShell ? "cards" : "default"}
				className={isParadevShell ? FLEET_RIGHT_AREA_CLASS : undefined}
				flush={isParadevShell}
				isFocused={isFocused}
				keepAliveTabs={RIGHT_PANE_KEPT_TABS}
				preloadTabIds={preloadTabIds}
				registry={registry}
				paneActions={rightPaneActions}
				contextMenuActions={rightContextMenuActions}
				onPaneError={reportRendererError}
				renderTabIcon={renderFleetTabIcon}
				hidesTabs={isLoneNewTab}
				foldsTabs
				renderBelowTabBar={() =>
					behindSince !== null && <PagesBehind since={behindSince} />
				}
				renameTabs={false}
				isPreviewTab={isPreviewTab}
				onTabClick={(tab, { wasActive }) => {
					const [page] = pageTabsOf([tab]);
					if (page && wasActive) openPaneMenu(page.paneId);
					if (!isPreviewTab(tab)) return;
					for (const pane of Object.values(tab.panes)) {
						store.getState().setPanePinned({ paneId: pane.id, pinned: true });
					}
				}}
				renderTabAccessory={(tab) => {
					const [page] = pageTabsOf([tab]);
					if (!page) return renderTabStatus(tab);
					if (page.page === waitingPage) return <FleetPageWaitingDot />;
					if (tab.id === activeTabId) return null;
					return (
						<FleetPageNewDot
							workspaceId={workspace.id}
							page={page.page}
							revision={page.revision}
						/>
					);
				}}
				renderTabDetail={(tab, { isActive }) => {
					const [page] = pageTabsOf([tab]);
					return (
						page && (
							<FleetPageTabDetail
								workspaceId={workspace.id}
								paneId={page.paneId}
								page={page.page}
								isActive={isActive}
							/>
						)
					);
				}}
				renderTabBarLeading={isFullScreen ? () => <WindowChrome /> : undefined}
				onAddTab={() => store.getState().addTab({ panes: [NEW_TAB_PANE] })}
				renderTabBarTrailing={() => (
					<>
						<FleetPanelMenu
							store={store}
							isFullScreen={isFullScreen}
							onToggleFullScreen={onToggleFullScreen}
							onHide={onHide}
						/>
						{barEnd}
					</>
				)}
				onBeforeCloseTab={onBeforeCloseTab}
				onInteractionStateChange={onInteractionStateChange}
				store={store}
			/>
		</div>
	);
}
