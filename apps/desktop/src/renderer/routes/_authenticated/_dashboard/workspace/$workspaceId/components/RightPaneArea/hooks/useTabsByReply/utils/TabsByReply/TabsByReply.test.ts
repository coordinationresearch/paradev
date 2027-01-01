import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createWorkspaceStore } from "@superset/panes";
import { handledReplies } from "renderer/routes/_authenticated/_dashboard/fleet/utils/handledReplies";
import { seenPages } from "renderer/routes/_authenticated/_dashboard/fleet/utils/seenPages";
import type { LastReply } from "renderer/routes/_authenticated/_dashboard/fleet/utils/tabsByReply";
import type { FleetPageSummary } from "shared/types/fleet-pages";
import type { BrowserPaneData, PaneViewerData } from "../../../../../../types";
import { getPaneKey } from "../../../../../../utils/getPaneKey";
import { NEW_TAB_PANE } from "../../../../../RightPaneNewTab/constants";
import { TabsByReply } from "./TabsByReply";

const at = (minute: number) => Date.UTC(2026, 0, 1, 0, minute);
const CORE = { title: "Core", url: "https://core.example.com/" };
const DAY = { title: "Timeline", url: "https://day.example.com/" };
const reply = (more: Partial<LastReply> = {}): LastReply => ({
	at: at(30),
	askedAt: at(20),
	words: "done: shipped.",
	links: [],
	waits: false,
	...more,
});
const listed = (page: string, minute: number): FleetPageSummary => ({
	page,
	title: `The ${page} page`,
	latest: 1,
	updatedAt: new Date(at(minute)).toISOString(),
});

let count = 0;
let stop = () => {};
beforeEach(() => {
	handledReplies.setState({ at: {} });
	seenPages.setState({ seen: { a: 1, b: 1, c: 1 }, queued: {} });
});
afterEach(() => stop());

function panel(
	opened: string[],
	pages: FleetPageSummary[] | null,
	id = `ws-${++count}`,
) {
	const store = createWorkspaceStore<PaneViewerData>({ getPaneKey });
	const { addTab } = store.getState();
	if (opened.length === 0) addTab({ panes: [NEW_TAB_PANE] });
	for (const page of opened)
		addTab({ panes: [{ kind: "fleet-page", data: { page } }] });
	let snapshot = pages;
	let changed = () => {};
	const state = { wait: 0, typing: false };
	const keeper = new TabsByReply(id, store, {
		pages: {
			getSnapshot: () => snapshot,
			subscribe: (onChange) => {
				changed = onChange;
				return () => {};
			},
		},
		msUntilIdle: () => state.wait,
		isTypingIn: () => state.typing,
	});
	stop = keeper.start();
	const nameOf = (tab: { panes: Record<string, { data: unknown }> }) => {
		const data = Object.values(tab.panes)[0]?.data as Partial<
			BrowserPaneData & { page: string }
		>;
		return data.page ?? data.pageTitle ?? "new";
	};
	return {
		id,
		store,
		keeper,
		state,
		names: () => store.getState().tabs.map(nameOf),
		front: () => {
			const tab = store.getState().getActiveTab();
			return tab && nameOf(tab);
		},
		publish: (page: string) =>
			store.getState().addTab({
				panes: [
					{
						kind: "fleet-page",
						data: { page, publish: `pub-${page}`, follows: true },
					},
				],
				focus: false,
			}),
		update: (next: FleetPageSummary[]) => {
			snapshot = next;
			changed();
		},
	};
}

describe("TabsByReply", () => {
	const pages = [listed("a", 1), listed("b", 5), listed("c", 9)];

	test("a reply's sites get tabs at the right end, the first one last, once", () => {
		const { keeper, names, front, store, id } = panel(["a", "b", "c"], pages);
		expect(names()).toEqual(["a", "b", "c"]);
		keeper.heard(reply({ links: [CORE, DAY] }));
		expect(names()).toEqual(["a", "b", "c", "Timeline", "Core"]);
		expect(front()).toBe("Core");

		const core = store.getState().tabs.at(-1);
		if (core) store.getState().removeTab(core.id);
		keeper.heard(reply({ links: [CORE, DAY] }));
		expect(names()).not.toContain("Core");
		expect(handledReplies.getState().at[id]).toBe(at(30));
	});

	test("the sites take the place of an unused panel's New Tab", () => {
		const { keeper, names } = panel([], []);
		keeper.heard(reply({ links: [CORE] }));
		expect(names()).toEqual(["Core"]);
	});

	test("nothing moves while the user uses the panel or its website", () => {
		for (const using of [{ wait: 60_000 }, { typing: true }]) {
			const { keeper, names, state } = panel(["a", "b", "c"], pages);
			keeper.heard(reply({ links: [CORE] }));
			Object.assign(state, using);
			keeper.heard(reply({ at: at(40), links: [DAY] }));
			expect(names()).toEqual(["a", "b", "c", "Core"]);
			stop();
		}
	});

	test("it moves once the user has left the panel alone", async () => {
		const { keeper, names, state } = panel(["a", "b", "c"], pages);
		state.wait = 5;
		keeper.heard(reply({ links: [CORE] }));
		expect(names()).toEqual(["a", "b", "c"]);
		state.wait = 0;
		await Bun.sleep(20);
		expect(names()).toEqual(["a", "b", "c", "Core"]);
	});

	test("a page that waits on the user comes to the front before a site", () => {
		const { keeper, names, front } = panel(["a", "b", "c"], pages);
		keeper.heard(
			reply({ links: [CORE], waits: true, words: "review: the b page?" }),
		);
		expect(names()).toEqual(["a", "c", "Core", "b"]);
		expect(front()).toBe("b");
	});

	test("while the next turn runs, its new page comes forward and the reply keeps its order", () => {
		const { keeper, names, front, update } = panel(["a", "b", "c"], pages);
		keeper.heard(reply({ links: [CORE] }));
		keeper.heard(null);
		update([{ ...listed("a", 50), latest: 2 }, listed("b", 5), listed("c", 9)]);
		expect(names()).toEqual(["b", "c", "a", "Core"]);
		expect(front()).toBe("a");
	});

	test("a page on its way goes to the right end and to the front, once", () => {
		const { names, front, publish, store } = panel(["a", "b", "c"], pages);
		publish("d");
		expect(names()).toEqual(["a", "b", "c", "d"]);
		expect(front()).toBe("d");
		const other = store.getState().tabs[1];
		if (other) store.getState().setActiveTab(other.id);
		expect(front()).toBe("b");
	});

	test("a page on its way comes to the front before the list answers, and nothing else moves", () => {
		const { keeper, names, front, publish, update, id } = panel(
			["a", "b", "c"],
			null,
		);
		keeper.heard(reply({ links: [CORE] }));
		publish("d");
		expect(names()).toEqual(["a", "b", "c", "d"]);
		expect(front()).toBe("d");
		expect(handledReplies.getState().at[id]).toBeUndefined();
		update(pages);
		expect(names()).toEqual(["a", "b", "c", "d", "Core"]);
	});

	test("an order the user dragged stays until something new arrives", () => {
		const { names, store, update } = panel(["a", "b", "c"], pages);
		const { tabs, reorderTab } = store.getState();
		reorderTab({ tabId: tabs[2]?.id ?? "", toIndex: 0 });
		update([...pages]);
		expect(names()).toEqual(["c", "a", "b"]);
		update([listed("a", 1), listed("b", 60), listed("c", 9)]);
		expect(names()).toEqual(["a", "c", "b"]);
	});
});
