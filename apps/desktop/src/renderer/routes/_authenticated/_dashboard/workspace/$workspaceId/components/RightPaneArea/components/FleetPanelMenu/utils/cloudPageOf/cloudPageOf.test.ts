import { describe, expect, test } from "bun:test";
import type { Tab } from "@superset/panes";
import type { PaneViewerData } from "../../../../../../types";
import { cloudPageOf } from "./cloudPageOf";

const PAGE = { slug: "plan", pageId: "p1", title: "Plan" };

const tabOf = (...panes: { kind: string; data: unknown }[]) =>
	({
		id: "tab",
		panes: Object.fromEntries(
			panes.map((pane, i) => [`pane-${i}`, { ...pane, id: `pane-${i}` }]),
		),
	}) as unknown as Tab<PaneViewerData>;

describe("cloudPageOf", () => {
	test("finds a page in a tab of its own", () => {
		expect(cloudPageOf(tabOf({ kind: "page", data: PAGE }))).toEqual({
			data: PAGE,
			uiId: "pane-0",
		});
	});

	test("finds the page open in the Pages list, not the list", () => {
		const open = tabOf({
			kind: "pages-list",
			data: { kind: "pages-list", page: PAGE },
		});
		expect(cloudPageOf(open)?.data).toEqual(PAGE);
		const list = tabOf({ kind: "pages-list", data: { kind: "pages-list" } });
		expect(cloudPageOf(list)).toBeNull();
	});

	test("leaves a split page to its own header", () => {
		const split = tabOf(
			{ kind: "page", data: PAGE },
			{ kind: "terminal", data: {} },
		);
		expect(cloudPageOf(split)).toBeNull();
	});
});
