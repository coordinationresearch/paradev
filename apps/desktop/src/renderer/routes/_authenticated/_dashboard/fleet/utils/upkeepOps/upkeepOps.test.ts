import { describe, expect, test } from "bun:test";
import {
	createWorkspaceStore,
	type Tab,
	type WorkspaceState,
} from "@superset/panes";
import type { PaneViewerData } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import type { AppCollections } from "renderer/routes/_authenticated/providers/CollectionsProvider/collections";
import { registerV2PaneLayoutStore } from "renderer/stores/v2-pane-layout-stores";
import { createLiveTerminals } from "../../hooks/liveTerminals";
import { privatePageTitles } from "../privatePageTitles";
import { DEFAULT_TIDY_RULES } from "../tidyRules";
import {
	type ClosedPane,
	closeDeadPanes,
	type LayoutRow,
	openNewSidebar,
	openPage,
	restorePanes,
	type UpkeepEnv,
} from "./upkeepOps";

type Layout = WorkspaceState<PaneViewerData>;
const S = 1000;

function terminalTab(id: string, terminalId: string): Tab<PaneViewerData> {
	return {
		id,
		createdAt: 0,
		activePaneId: `${id}-p`,
		layout: { type: "pane", paneId: `${id}-p` },
		panes: {
			[`${id}-p`]: {
				id: `${id}-p`,
				kind: "terminal",
				data: { terminalId } as PaneViewerData,
			},
		},
	};
}

const layout = (
	activeTabId: string,
	...tabs: Tab<PaneViewerData>[]
): Layout => ({
	version: 1,
	tabs,
	activeTabId,
});

const EMPTY: Layout = { version: 1, tabs: [], activeTabId: null };

function setup(rows: Record<string, LayoutRow>) {
	const map = new Map(Object.entries(rows));
	const workspaceLocalState = {
		get: (id: string) => map.get(id),
		update: (id: string, mutate: (draft: LayoutRow) => void) => {
			const current = map.get(id);
			if (!current) return;
			const draft = structuredClone(current);
			mutate(draft);
			map.set(id, draft);
		},
	};
	const live = createLiveTerminals();
	live.setConnection("h", 0);
	const env: UpkeepEnv = {
		collections: { workspaceLocalState } as unknown as Pick<
			AppCollections,
			"workspaceLocalState"
		>,
		rows: () => map.values(),
		hostOf: () => "h",
		live,
		closed: new Map<string, ClosedPane>(),
		savedAtStart: null,
	};
	return { env, map, live };
}

/** Two settled readings 90 s apart that list only `ids`. */
function twoMisses(
	live: ReturnType<typeof createLiveTerminals>,
	ids: string[],
) {
	live.record("h", new Set(ids), 300 * S);
	live.record("h", new Set(ids), 390 * S);
}

const pass = (env: UpkeepEnv, lookedAt: string[] = [], now = 390 * S) =>
	closeDeadPanes(env, {
		lookedAt: new Set(lookedAt),
		rules: DEFAULT_TIDY_RULES,
		now,
	});

describe("closeDeadPanes", () => {
	test("closes a gone pane in a workspace that isn't open, and keeps the live one", () => {
		const { env, map, live } = setup({
			w: {
				workspaceId: "w",
				paneLayout: layout(
					"live",
					terminalTab("live", "t-live"),
					terminalTab("dead", "t-dead"),
				),
				rightPaneLayout: EMPTY,
			},
		});
		twoMisses(live, ["t-live"]);
		pass(env);
		expect(map.get("w")?.paneLayout?.tabs.map((t) => t.id)).toEqual(["live"]);
		expect(env.closed.get("t-dead")?.place.tab?.index).toBe(1);
	});

	test("leaves the pane the user is looking at", () => {
		const { env, map, live } = setup({
			w: {
				workspaceId: "w",
				paneLayout: layout("dead", terminalTab("dead", "t-dead")),
			},
		});
		twoMisses(live, []);
		pass(env, ["dead-p"]);
		expect(map.get("w")?.paneLayout?.tabs).toHaveLength(1);
	});

	test("closes in an open workspace without the close that ends terminals", () => {
		const store = createWorkspaceStore<PaneViewerData>({
			initialState: layout(
				"live",
				terminalTab("live", "t-live"),
				terminalTab("dead", "t-dead"),
			),
		});
		const closed: string[] = [];
		store.getState().subscribePaneClose((panes) => {
			for (const pane of panes) closed.push(pane.id);
		});
		const unregister = registerV2PaneLayoutStore("open", "paneLayout", store);
		try {
			const { env, live } = setup({
				open: { workspaceId: "open", paneLayout: EMPTY },
			});
			twoMisses(live, ["t-live"]);
			expect(pass(env)).toEqual([]);
			expect(store.getState().tabs.map((t) => t.id)).toEqual(["live"]);
			expect(closed).toEqual([]);
		} finally {
			unregister();
		}
	});

	test("says which open workspace lost its front pane", () => {
		const store = createWorkspaceStore<PaneViewerData>({
			initialState: layout(
				"dead",
				terminalTab("live", "t-live"),
				terminalTab("dead", "t-dead"),
			),
		});
		const unregister = registerV2PaneLayoutStore("open", "paneLayout", store);
		try {
			const { env, live } = setup({
				open: { workspaceId: "open", paneLayout: EMPTY },
			});
			twoMisses(live, ["t-live"]);
			expect(pass(env)).toEqual(["open"]);
		} finally {
			unregister();
		}
	});
});

describe("closeDeadPanes: a pane added to a closed workspace later", () => {
	test("is new: exempt from misses until a reading lists its terminal", () => {
		const { env, map, live } = setup({
			w: {
				workspaceId: "w",
				paneLayout: layout("a", terminalTab("a", "t-a")),
			},
		});
		pass(env, [], 0);
		map.get("w")?.paneLayout?.tabs.push(terminalTab("b", "t-b"));
		twoMisses(live, ["t-a"]);
		pass(env);
		expect(map.get("w")?.paneLayout?.tabs.map((t) => t.id)).toEqual(["a", "b"]);
	});
});

describe("restorePanes", () => {
	test("a closed pane whose terminal is listed again goes back to its old place", () => {
		const { env, map, live } = setup({
			w: {
				workspaceId: "w",
				paneLayout: layout(
					"a",
					terminalTab("a", "t-a"),
					terminalTab("b", "t-b"),
					terminalTab("c", "t-c"),
				),
			},
		});
		twoMisses(live, ["t-a", "t-c"]);
		pass(env);
		expect(map.get("w")?.paneLayout?.tabs.map((t) => t.id)).toEqual(["a", "c"]);
		live.record("h", new Set(["t-a", "t-b", "t-c"]), 450 * S);
		restorePanes(env);
		const back = map.get("w")?.paneLayout;
		expect(back?.tabs.map((t) => t.id)).toEqual(["a", "b", "c"]);
		expect(back?.activeTabId).toBe("a");
		expect(env.closed.size).toBe(0);
	});
});

describe("a private page request", () => {
	const PAGE = `fp-${"a".repeat(32)}`;
	const request = { workspaceId: "w", page: PAGE, revision: 2, at: 1 };
	const sidebarOf = (sidebar: Layout | undefined) =>
		(sidebar?.tabs ?? []).flatMap((tab) =>
			Object.values(tab.panes).map(({ kind, data }) => ({
				kind,
				data: data as unknown,
			})),
		);
	const shown = (revision: number) => ({
		kind: "fleet-page",
		data: { page: PAGE, revision, follows: true },
	});

	test("for a publish with no number yet opens that publish", () => {
		const { env, map } = setup({ w: { workspaceId: "w" } });
		const publish = `pub-${"b".repeat(32)}`;
		openPage(env.collections, { workspaceId: "w", page: PAGE, publish, at: 1 });
		expect(sidebarOf(map.get("w")?.rightPaneLayout)).toEqual([
			{ kind: "fleet-page", data: { page: PAGE, publish, follows: true } },
		]);
	});

	test("whose files aren't here yet names its tab, and never saves the title", () => {
		const { env, map } = setup({ w: { workspaceId: "w" } });
		const publish = `pub-${"b".repeat(32)}`;
		const title = "Invented announcement";
		openPage(env.collections, {
			workspaceId: "w",
			page: PAGE,
			publish,
			title,
			at: 1,
		});
		const { getSnapshot } = privatePageTitles.whole("w", "pane-1", PAGE);
		expect(getSnapshot()).toBe(title);
		expect(sidebarOf(map.get("w")?.rightPaneLayout)).toEqual([
			{ kind: "fleet-page", data: { page: PAGE, publish, follows: true } },
		]);
		expect(JSON.stringify(map.get("w"))).not.toContain(title);
	});

	test("opens in the workspace it names while another is on screen", () => {
		const other = createWorkspaceStore<PaneViewerData>({ initialState: EMPTY });
		const unregister = registerV2PaneLayoutStore(
			"other",
			"rightPaneLayout",
			other,
		);
		try {
			const { env, map } = setup({
				w: { workspaceId: "w", rightSidebarOpen: false },
				other: { workspaceId: "other", rightPaneLayout: EMPTY },
			});
			openPage(env.collections, request);
			expect(sidebarOf(map.get("w")?.rightPaneLayout)).toEqual([shown(2)]);
			expect(map.get("w")?.rightSidebarOpen).toBe(true);
			expect(other.getState().tabs).toEqual([]);
			expect(map.get("other")?.rightPaneLayout).toEqual(EMPTY);
		} finally {
			unregister();
		}
	});

	test("a newer one moves the pane on screen to its version", () => {
		const store = createWorkspaceStore<PaneViewerData>({ initialState: EMPTY });
		const unregister = registerV2PaneLayoutStore("w", "rightPaneLayout", store);
		try {
			const { env } = setup({
				w: { workspaceId: "w", rightSidebarOpen: true },
			});
			openPage(env.collections, request);
			openPage(env.collections, { ...request, revision: 3, at: 2 });
			const { tabs, activeTabId } = store.getState();
			expect(sidebarOf({ version: 1, tabs, activeTabId })).toEqual([shown(3)]);
		} finally {
			unregister();
		}
	});

	test("with no row here it fails, and opens no other page", () => {
		const { env, map } = setup({});
		expect(() => openPage(env.collections, request)).toThrow();
		expect(map.size).toBe(0);
	});
});

describe("the ops the fork sends through runPaneLayoutOp", () => {
	test("open pages puts the Pages list in the sidebar and opens it", () => {
		const { env, map } = setup({
			w: {
				workspaceId: "w",
				paneLayout: EMPTY,
				rightPaneLayout: EMPTY,
				rightSidebarOpen: false,
			},
		});
		openPage(env.collections, { workspaceId: "w", slug: "plan", at: 1 });
		const row = map.get("w");
		const sidebar = row?.rightPaneLayout;
		const tab = sidebar?.tabs.find((t) => t.id === sidebar.activeTabId);
		const pane = tab?.activePaneId ? tab.panes[tab.activePaneId] : undefined;
		expect(pane?.kind).toBe("pages-list");
		expect(row?.rightSidebarOpen).toBe(true);
	});

	test("a website or file from another Mac opens in a closed sidebar, and one in the background leaves it closed", () => {
		const { env, map } = setup({
			w: {
				workspaceId: "w",
				paneLayout: EMPTY,
				rightPaneLayout: EMPTY,
				rightSidebarOpen: false,
			},
		});
		const kinds = () =>
			map
				.get("w")
				?.rightPaneLayout?.tabs.flatMap((tab) =>
					Object.values(tab.panes).map((pane) => pane.kind),
				);
		openPage(env.collections, {
			workspaceId: "w",
			at: 1,
			pane: { tool: "file", path: "/w/a.md" },
			background: true,
		});
		expect(kinds()).toEqual(["file"]);
		expect(map.get("w")?.rightSidebarOpen).toBe(false);
		openPage(env.collections, {
			workspaceId: "w",
			at: 2,
			pane: { tool: "browser", url: "http://100.1.2.3:8791/x/" },
		});
		expect(kinds()).toEqual(["file", "browser"]);
		const row = map.get("w");
		const sidebar = row?.rightPaneLayout;
		const front = sidebar?.tabs.find((t) => t.id === sidebar.activeTabId);
		expect(Object.values(front?.panes ?? {})[0]?.data).toMatchObject({
			url: "http://100.1.2.3:8791/x/",
		});
		expect(row?.rightSidebarOpen).toBe(true);
	});

	test("sidebar opens a closed sidebar", () => {
		const { env, map } = setup({
			w: {
				workspaceId: "w",
				paneLayout: EMPTY,
				rightSidebarOpen: false,
			},
		});
		openNewSidebar(env.collections, "w");
		expect(map.get("w")?.rightSidebarOpen).toBe(true);
	});
});
