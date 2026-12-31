import { describe, expect, test } from "bun:test";
import { createWorkspaceStore } from "@superset/panes";
import { describePaneLayout } from "renderer/routes/_authenticated/utils/runPaneLayoutOp/utils/describePaneLayout";
import { FLEET_PAGE_PANE_KIND, type PaneViewerData } from "../../types";
import { getPaneKey } from "../getPaneKey";
import { openFleetPagePaneInStore } from "./openFleetPagePaneInStore";

const PAGE = `fp-${"a".repeat(32)}`;
const PUBLISH = `pub-${"c".repeat(32)}`;
const OTHER = `fp-${"b".repeat(32)}`;

function openedStore() {
	const store = createWorkspaceStore<PaneViewerData>({ getPaneKey });
	openFleetPagePaneInStore(store, PAGE);
	return store;
}
const panesOf = (store: ReturnType<typeof openedStore>) =>
	store.getState().tabs.flatMap((tab) => Object.values(tab.panes));

describe("openFleetPagePaneInStore", () => {
	test("saves the page id alone, under a kind no cloud lookup reads", () => {
		const [pane] = panesOf(openedStore());
		expect(pane?.kind).toBe(FLEET_PAGE_PANE_KIND);
		expect(pane?.data as unknown).toEqual({ page: PAGE });
	});

	test("a page already open comes forward at the version it was left on", () => {
		const store = openedStore();
		const [pane] = panesOf(store);
		if (!pane) throw new Error("no pane");
		store.getState().setPaneData({
			paneId: pane.id,
			data: { page: PAGE, revision: 1 },
		});
		openFleetPagePaneInStore(store, OTHER);
		openFleetPagePaneInStore(store, PAGE);
		expect(panesOf(store)).toHaveLength(2);
		expect(store.getState().getActivePane()?.pane.data as unknown).toEqual({
			page: PAGE,
			revision: 1,
		});
	});

	test("a named version takes over the pane that is already open", () => {
		const store = openedStore();
		openFleetPagePaneInStore(store, OTHER);
		openFleetPagePaneInStore(store, PAGE, { revision: 3 });
		expect(panesOf(store)).toHaveLength(2);
		expect(store.getState().getActivePane()?.pane.data as unknown).toEqual({
			page: PAGE,
			revision: 3,
			follows: true,
		});
	});

	test("the layout an agent can read names neither the page nor its id", () => {
		const store = openedStore();
		openFleetPagePaneInStore(store, PAGE, { publish: PUBLISH });
		const { tabs, activeTabId } = store.getState();
		const layout = describePaneLayout({ version: 1, tabs, activeTabId });
		expect(layout.tabs[0]?.panes[0]).toMatchObject({
			kind: FLEET_PAGE_PANE_KIND,
			title: null,
		});
		expect(JSON.stringify(layout)).not.toContain(PAGE);
		expect(JSON.stringify(layout)).not.toContain(PUBLISH);
	});
});
