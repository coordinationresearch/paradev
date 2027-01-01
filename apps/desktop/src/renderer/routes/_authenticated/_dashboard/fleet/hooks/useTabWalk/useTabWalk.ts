import type { WorkspaceStore } from "@superset/panes";
import type { MutableRefObject } from "react";
import { useHotkey } from "renderer/hotkeys";
import { electronTrpcClient } from "renderer/lib/trpc-client";
import type { PaneViewerData } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import type { StoreApi } from "zustand/vanilla";
import { keyPane } from "../../utils/keyPane";
import { type TabArea, type TabStrip, tabWalkStop } from "../../utils/tabWalk";

type Store = StoreApi<WorkspaceStore<PaneViewerData>>;

const NO_TABS: TabStrip = { ids: [], activeId: null };

function stripOf(store: Store): TabStrip {
	const { tabs, activeTabId } = store.getState();
	return { ids: tabs.map((tab) => tab.id), activeId: activeTabId };
}

const holdsPane = (store: Store, paneId: string) =>
	store.getState().tabs.some((tab) => paneId in tab.panes);

/** Takes the keyboard back from a website, so the pane shown next can have it. */
function leaveSite(): void {
	if (document.activeElement instanceof HTMLElement) {
		document.activeElement.blur();
	}
	void electronTrpcClient.browser.focusHost.mutate();
}

function show(store: Store, tabId: string): void {
	const state = store.getState();
	const paneId = state.getTab(tabId)?.activePaneId;
	if (paneId) state.focusPane(paneId);
	else state.setActiveTab(tabId);
}

/**
 * Previous and next tab walk everything the session has: the main area's tabs,
 * then the right sidebar's, which opens when it was closed.
 */
export function useTabWalk({
	centerStore,
	rightStore,
	enabled,
	isOpen,
	isExpanded,
	open,
	activeAreaRef,
	focusSidebarWhenInteractive,
}: {
	centerStore: Store;
	rightStore: Store;
	/** False while the right sidebar holds no tabs of its own. */
	enabled: boolean;
	isOpen: boolean;
	/** The right sidebar covers the main area, so the walk stays in it. */
	isExpanded: boolean;
	open: () => void;
	activeAreaRef: MutableRefObject<TabArea>;
	focusSidebarWhenInteractive: () => void;
}): void {
	const walk = (step: 1 | -1) => {
		const covers = enabled && isOpen && isExpanded;
		const site = keyPane();
		const isInRight = site
			? holdsPane(rightStore, site)
			: activeAreaRef.current === "right";
		const isRight = covers || (enabled && isOpen && isInRight);
		const stop = tabWalkStop({
			center: covers ? NO_TABS : stripOf(centerStore),
			right: enabled ? stripOf(rightStore) : NO_TABS,
			area: isRight ? "right" : "center",
			step,
		});
		if (!stop) return;
		if (site) leaveSite();
		show(stop.area === "right" ? rightStore : centerStore, stop.id);
		activeAreaRef.current = stop.area;
		if (stop.area === "right" && !isOpen) {
			open();
			focusSidebarWhenInteractive();
		}
	};
	useHotkey("PREV_TAB", () => walk(-1));
	useHotkey("NEXT_TAB", () => walk(1));
}
