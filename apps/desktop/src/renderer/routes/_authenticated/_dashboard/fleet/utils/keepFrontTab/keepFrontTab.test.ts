import { expect, jest, test } from "bun:test";
import {
	createWorkspaceStore,
	type Tab,
	type WorkspaceState,
} from "@superset/panes";
import type { PaneViewerData } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import type { AppCollections } from "renderer/routes/_authenticated/providers/CollectionsProvider/collections";
import { keepFrontTab } from "./keepFrontTab";

type Layout = WorkspaceState<PaneViewerData>;

function terminalTab(id: string): Tab<PaneViewerData> {
	const pane = (paneId: string) => ({
		id: paneId,
		kind: "terminal",
		data: { terminalId: paneId } as PaneViewerData,
	});
	return {
		id,
		createdAt: 0,
		activePaneId: `${id}-1`,
		layout: {
			type: "split",
			direction: "horizontal",
			first: { type: "pane", paneId: `${id}-1` },
			second: { type: "pane", paneId: `${id}-2` },
		},
		panes: { [`${id}-1`]: pane(`${id}-1`), [`${id}-2`]: pane(`${id}-2`) },
	};
}

function setup(savedTabs = ["setup", "claude"]) {
	const row: { paneLayout: Layout } = {
		paneLayout: {
			version: 1,
			tabs: savedTabs.map(terminalTab),
			activeTabId: "setup",
		},
	};
	let saves = 0;
	const collections = {
		workspaceLocalState: {
			get: (id: string) => (id === "w" ? row : undefined),
			update: (_id: string, change: (draft: typeof row) => void) => {
				saves++;
				change(row);
			},
		},
	} as unknown as Pick<AppCollections, "workspaceLocalState">;
	const store = createWorkspaceStore<PaneViewerData>({
		initialState: {
			version: 1,
			tabs: ["setup", "claude"].map(terminalTab),
			activeTabId: "setup",
		},
	});
	const stop = keepFrontTab(collections, "w", store);
	return { row, store, stop, saves: () => saves };
}

test("the front tab and its front pane are saved, in one save", () => {
	const { row, store, stop, saves } = setup();
	store.getState().setActiveTab("claude");
	store.getState().setActivePane({ tabId: "claude", paneId: "claude-2" });
	stop();
	expect(row.paneLayout.activeTabId).toBe("claude");
	expect(row.paneLayout.tabs[1]?.activePaneId).toBe("claude-2");
	expect(row.paneLayout.tabs[0]?.activePaneId).toBe("setup-1");
	expect(saves()).toBe(1);
});

test("closing the window saves a change still waiting", () => {
	const { row, store, stop } = setup();
	store.getState().setActiveTab("claude");
	window.dispatchEvent(new Event("pagehide"));
	expect(row.paneLayout.activeTabId).toBe("claude");
	stop();
});

test("nothing is saved when the front ends where it was", () => {
	const { store, stop, saves } = setup();
	store.getState().setActiveTab("claude");
	store.getState().setActiveTab("setup");
	stop();
	expect(saves()).toBe(0);
});

test("a tab the saved layout doesn't have is never its front", () => {
	const { row, store, stop } = setup(["setup"]);
	store.getState().setActiveTab("claude");
	stop();
	expect(row.paneLayout.activeTabId).toBe("setup");
});

test("a tab whose front pane isn't saved yet is still saved as the front", () => {
	const { row, store, stop } = setup();
	const claude = row.paneLayout.tabs[1];
	if (claude) delete claude.panes["claude-2"];
	store.getState().setActivePane({ tabId: "claude", paneId: "claude-2" });
	store.getState().setActiveTab("claude");
	stop();
	expect(row.paneLayout.activeTabId).toBe("claude");
	expect(claude?.activePaneId).toBe("claude-1");
});

test("a stream of other changes doesn't postpone the save", () => {
	jest.useFakeTimers();
	try {
		const { row, store, stop } = setup();
		store.getState().setActiveTab("claude");
		for (let i = 0; i < 3; i++) {
			jest.advanceTimersByTime(400);
			store.setState({});
		}
		expect(row.paneLayout.activeTabId).toBe("claude");
		stop();
	} finally {
		jest.useRealTimers();
	}
});
