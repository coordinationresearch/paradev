import {
	createWorkspaceStore,
	findFirstPaneId,
	findPanePath,
	type LayoutNode,
	type Pane,
	type SplitPosition,
	type Tab,
	type WorkspaceState,
} from "@superset/panes";

type Layout<T> = WorkspaceState<T>;

/** Where a pane the fork closed was, so it can go back if its terminal returns. */
export interface PanePlace<T> {
	pane: Pane<T>;
	/** Alone in its tab: that tab, put back whole at its old index. */
	tab?: { tab: Tab<T>; index: number };
	/**
	 * Beside other panes: one of them, the pane's side of it, and the tab's
	 * index, where the pane goes back alone if that sibling is gone too.
	 */
	beside?: {
		tabId: string;
		paneId: string;
		position: SplitPosition;
		index: number;
	};
}

function nodeAt(node: LayoutNode, path: readonly string[]): LayoutNode | null {
	let at: LayoutNode = node;
	for (const branch of path) {
		if (at.type !== "split") return null;
		at = branch === "first" ? at.first : at.second;
	}
	return at;
}

/** Where `paneId` sits in `layout`, or null when no tab holds it. */
export function placeOf<T>(
	layout: Layout<T>,
	paneId: string,
): PanePlace<T> | null {
	const index = layout.tabs.findIndex((tab) => tab.panes[paneId]);
	const tab = layout.tabs[index];
	const pane = tab?.panes[paneId];
	if (!tab || !pane) return null;
	const path = findPanePath(tab.layout, paneId);
	if (!path || path.length === 0) return { pane, tab: { tab, index } };
	const parent = nodeAt(tab.layout, path.slice(0, -1));
	if (!parent || parent.type !== "split") return { pane, tab: { tab, index } };
	const isSecond = path[path.length - 1] === "second";
	const sibling = findFirstPaneId(isSecond ? parent.first : parent.second);
	if (!sibling) return { pane, tab: { tab, index } };
	const horizontal = parent.direction === "horizontal";
	const position: SplitPosition = isSecond
		? horizontal
			? "right"
			: "bottom"
		: horizontal
			? "left"
			: "top";
	return {
		pane,
		beside: { tabId: tab.id, paneId: sibling, position, index },
	};
}

/**
 * `layout` with the pane from `place` back where it was, keeping the user's active
 * tab. A pane that already holds the terminal alone in a tab of its own
 * (upstream's reconcile adds one at the end of the row) gives way to it.
 * A split pane whose sibling is gone too goes back alone in a tab at its
 * old index, so when that sibling returns it finds this pane and splits
 * back. Null when a lone pane's tab is back already; reconcile's tab stays.
 */
export function withPaneRestored<T>(
	layout: Layout<T>,
	place: PanePlace<T>,
	holdsTerminal: (pane: Pane<T>) => boolean,
): Layout<T> | null {
	const store = createWorkspaceStore<T>({ initialState: layout });
	const state = () => store.getState();
	const activeTabId = layout.activeTabId;
	if (state().getPane(place.pane.id)) return null;

	if (place.tab && state().getTab(place.tab.tab.id)) return null;
	const sibling = place.beside?.paneId;
	const siblingTab = sibling
		? state().tabs.find((tab) => tab.panes[sibling])
		: undefined;

	for (const tab of [...state().tabs]) {
		const panes = Object.values(tab.panes);
		const only = panes.length === 1 ? panes[0] : undefined;
		if (only && holdsTerminal(only)) {
			state().removeTab(tab.id, { intent: "remove" });
		}
	}

	if (place.tab) {
		state().insertTab({ tab: place.tab.tab, index: place.tab.index });
	} else if (place.beside && siblingTab) {
		const before = siblingTab.activePaneId;
		state().addPane({
			tabId: siblingTab.id,
			relativeToPaneId: place.beside.paneId,
			position: place.beside.position,
			pane: place.pane,
		});
		if (before) {
			state().setActivePane({ tabId: siblingTab.id, paneId: before });
		}
	} else if (place.beside) {
		state().insertTab({
			tab: {
				id: crypto.randomUUID(),
				createdAt: Date.now(),
				activePaneId: place.pane.id,
				layout: { type: "pane", paneId: place.pane.id },
				panes: { [place.pane.id]: place.pane },
			},
			index: place.beside.index,
		});
	}
	const keep =
		activeTabId && state().getTab(activeTabId)
			? activeTabId
			: state().activeTabId;
	return { version: 1, tabs: state().tabs, activeTabId: keep };
}
