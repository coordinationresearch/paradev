import type { WorkspaceStore } from "@superset/panes";
import { useEffect, useLayoutEffect, useRef } from "react";
import type { StoreApi } from "zustand/vanilla";
import { isNewTab, NEW_TAB_PANE } from "../../components/RightPaneNewTab";
import type { PaneViewerData } from "../../types";

type RightStore = StoreApi<WorkspaceStore<PaneViewerData>>;

function removeNewTabs(store: RightStore, keepTabId: string | null): void {
	for (const tab of store.getState().tabs) {
		if (tab.id !== keepTabId && isNewTab(tab)) {
			store.getState().removeTab(tab.id);
		}
	}
}

/**
 * The panel stays open until the user hides it, so an open panel
 * with nothing in it holds a New Tab, which shows the tools and no tab. That
 * New Tab goes once another tab is in front or the user comes back to the session.
 */
export function useNewTabWhileInUse({
	store,
	isOpen,
	enabled,
	close,
}: {
	store: RightStore;
	isOpen: boolean;
	enabled: boolean;
	close: () => void;
}): void {
	const arrivedIn = useRef<RightStore | null>(null);

	useLayoutEffect(() => {
		if (!enabled) return;
		if (arrivedIn.current !== store) {
			arrivedIn.current = store;
			const { tabs, activeTabId } = store.getState();
			removeNewTabs(store, tabs.every(isNewTab) ? activeTabId : null);
		}
		if (isOpen && store.getState().tabs.length === 0) {
			store.getState().addTab({ panes: [NEW_TAB_PANE] });
		}
	}, [store, isOpen, enabled]);

	useEffect(() => {
		if (!enabled) return;
		return store.subscribe(({ tabs, activeTabId }, previous) => {
			if (tabs.length > 0) {
				removeNewTabs(store, activeTabId);
				return;
			}
			if (!isOpen || previous.tabs.length === 0) return;
			if (previous.tabs.every(isNewTab)) close();
			else store.getState().addTab({ panes: [NEW_TAB_PANE] });
		});
	}, [store, isOpen, enabled, close]);
}
