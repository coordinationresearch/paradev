import { describe, expect, test } from "bun:test";
import { createWorkspaceStore, type WorkspaceState } from "@superset/panes";
import { noteOpenedPanes, wasOpenedWith } from "./openedPanes";

type D = { terminalId: string };
const pane = (id: string) => ({
	id,
	kind: "terminal",
	data: { terminalId: id },
});

describe("openedPanes", () => {
	test("panes there when the layout became ready are saved; later ones are new", () => {
		const store = createWorkspaceStore<D>();
		store.getState().addTab({ panes: [pane("old")] });
		noteOpenedPanes(store, undefined, true);
		store.getState().addTab({ panes: [pane("new")] });
		noteOpenedPanes(store, undefined, true);
		expect(wasOpenedWith(store, "old")).toBe(true);
		expect(wasOpenedWith(store, "new")).toBe(false);
	});

	test("the saved row counts while the store is still empty", () => {
		const store = createWorkspaceStore<D>();
		const saved: WorkspaceState<D> = {
			version: 1,
			activeTabId: "t",
			tabs: [
				{
					id: "t",
					createdAt: 0,
					activePaneId: "row",
					layout: { type: "pane", paneId: "row" },
					panes: { row: pane("row") },
				},
			],
		};
		noteOpenedPanes(store, undefined, false);
		noteOpenedPanes(store, saved, true);
		expect(wasOpenedWith(store, "row")).toBe(true);
	});

	test("an unnoted store or a workspace with no store counts as saved", () => {
		expect(wasOpenedWith(createWorkspaceStore(), "x")).toBe(true);
		expect(wasOpenedWith(undefined, "x")).toBe(true);
	});
});
