import { describe, expect, test } from "bun:test";
import {
	createWorkspaceStore,
	type Pane,
	type WorkspaceState,
} from "@superset/panes";
import { type PanePlace, placeOf, withPaneRestored } from "./panePlaces";

type D = { terminalId: string };
const term = (id: string): Pane<D> => ({
	id,
	kind: "terminal",
	data: { terminalId: `t-${id}` },
});

function seed(): WorkspaceState<D> {
	const store = createWorkspaceStore<D>();
	const s = store.getState();
	s.addTab({ id: "one", panes: [term("a")] });
	s.addTab({ id: "two", panes: [term("b")] });
	s.addPane({ tabId: "two", pane: term("c"), position: "right" });
	s.addTab({ id: "three", panes: [term("d")] });
	s.setActiveTab("one");
	const { tabs, activeTabId } = store.getState();
	return { version: 1, tabs, activeTabId };
}

/** What `runPaneLayoutOp`'s close leaves: the pane gone, the active tab kept. */
function withoutPane(layout: WorkspaceState<D>, paneId: string) {
	const store = createWorkspaceStore<D>({ initialState: layout });
	const tab = layout.tabs.find((t) => t.panes[paneId]);
	if (tab) store.getState().closePane({ tabId: tab.id, paneId });
	const { tabs, activeTabId } = store.getState();
	return { version: 1 as const, tabs, activeTabId };
}

const holds = (terminalId: string) => (pane: Pane<D>) =>
	pane.data.terminalId === terminalId;

describe("panePlaces", () => {
	test("a lone pane's place is its tab and index", () => {
		const place = placeOf(seed(), "d");
		expect(place?.tab?.index).toBe(2);
		expect(place?.beside).toBeUndefined();
	});

	test("a split pane's place is its sibling and side", () => {
		expect(placeOf(seed(), "c")?.beside).toEqual({
			tabId: "two",
			paneId: "b",
			position: "right",
			index: 1,
		});
		expect(placeOf(seed(), "b")?.beside).toEqual({
			tabId: "two",
			paneId: "c",
			position: "left",
			index: 1,
		});
	});

	test("a lone pane goes back as its tab at its old index, the user's tab still in front", () => {
		const before = seed();
		const place = placeOf(before, "d");
		const restored = withPaneRestored(
			withoutPane(before, "d"),
			place as PanePlace<D>,
			holds("t-d"),
		);
		expect(restored?.tabs.map((t) => t.id)).toEqual(["one", "two", "three"]);
		expect(restored?.activeTabId).toBe("one");
	});

	test("a split pane goes back beside its sibling", () => {
		const before = seed();
		const place = placeOf(before, "c");
		const after = withoutPane(before, "c");
		const restored = withPaneRestored(
			after,
			place as PanePlace<D>,
			holds("t-c"),
		);
		const two = restored?.tabs.find((t) => t.id === "two");
		expect(two?.layout).toEqual(before.tabs[1]?.layout);
		expect(two?.activePaneId).toBe(after.tabs[1]?.activePaneId);
	});

	test("a tab reconcile added for the returning terminal gives way", () => {
		const before = seed();
		const place = placeOf(before, "d");
		const store = createWorkspaceStore<D>({
			initialState: withoutPane(before, "d"),
		});
		store.getState().addTab({
			id: "reconciled",
			panes: [{ id: "r", kind: "terminal", data: { terminalId: "t-d" } }],
		});
		store.getState().setActiveTab("one");
		const { tabs, activeTabId } = store.getState();
		const restored = withPaneRestored(
			{ version: 1, tabs, activeTabId },
			place as PanePlace<D>,
			holds("t-d"),
		);
		expect(restored?.tabs.map((t) => t.id)).toEqual(["one", "two", "three"]);
	});

	test("both panes of a split closed together come back split", () => {
		const before = seed();
		const placeB = placeOf(before, "b") as PanePlace<D>;
		const placeC = placeOf(before, "c") as PanePlace<D>;
		const gone = withoutPane(withoutPane(before, "c"), "b");
		const first = withPaneRestored(gone, placeB, holds("t-b"));
		expect(first?.tabs.map((t) => Object.keys(t.panes))).toEqual([
			["a"],
			["b"],
			["d"],
		]);
		expect(first?.activeTabId).toBe("one");
		const second = withPaneRestored(
			first as WorkspaceState<D>,
			placeC,
			holds("t-c"),
		);
		expect(second?.tabs[1]?.layout).toEqual(before.tabs[1]?.layout);
		expect(second?.activeTabId).toBe("one");
	});

	test("nothing goes back when the pane is there already", () => {
		const before = seed();
		const place = placeOf(before, "c");
		expect(
			withPaneRestored(before, place as PanePlace<D>, holds("t-c")),
		).toBeNull();
	});
});
