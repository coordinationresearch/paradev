import type { WorkspaceState, WorkspaceStore } from "@superset/panes";
import type { PaneViewerData } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import type { AppCollections } from "renderer/routes/_authenticated/providers/CollectionsProvider/collections";
import type { StoreApi } from "zustand";

type Collections = Pick<AppCollections, "workspaceLocalState">;
type Store = StoreApi<WorkspaceStore<PaneViewerData>>;

/** Each save rewrites every workspace's row, so a run of tab steps makes one. */
const SAVE_AFTER_MS = 1_000;

function save(collections: Collections, workspaceId: string, store: Store) {
	const row = collections.workspaceLocalState.get(workspaceId);
	const saved = row?.paneLayout as WorkspaceState<PaneViewerData> | undefined;
	const { tabs, activeTabId } = store.getState();
	const savedTab = saved?.tabs.find(({ id }) => id === activeTabId);
	if (!saved || !savedTab) return;
	const front = tabs.find(({ id }) => id === activeTabId)?.activePaneId;
	const paneId = front && savedTab.panes[front] ? front : savedTab.activePaneId;
	if (saved.activeTabId === activeTabId && savedTab.activePaneId === paneId) {
		return;
	}
	collections.workspaceLocalState.update(workspaceId, (draft) => {
		const layout = draft.paneLayout as WorkspaceState<PaneViewerData>;
		layout.activeTabId = activeTabId;
		for (const tab of layout.tabs) {
			if (tab.id === activeTabId) tab.activePaneId = paneId;
		}
	});
}

/**
 * Upstream saves the front tab only when a tab is added or removed, so after
 * a relaunch a workspace on another Mac opened on its first tab until that
 * Mac answered. Returns the stop, which saves a change still waiting.
 */
export function keepFrontTab(
	collections: Collections,
	workspaceId: string,
	store: Store,
): () => void {
	let timer: ReturnType<typeof setTimeout> | null = null;
	const flush = () => {
		if (timer === null) return;
		clearTimeout(timer);
		timer = null;
		save(collections, workspaceId, store);
	};
	const off = store.subscribe(() => {
		timer ??= setTimeout(flush, SAVE_AFTER_MS);
	});
	window.addEventListener("pagehide", flush);
	return () => {
		window.removeEventListener("pagehide", flush);
		off();
		flush();
	};
}
