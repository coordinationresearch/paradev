import { describe, expect, test } from "bun:test";
import type { Tab } from "@superset/panes";
import type { PaneViewerData } from "../../../../types";
import { pagesToPreload } from "./pagesToPreload";

const tab = (id: string, ...panes: { kind: string; data?: unknown }[]) =>
	({
		id,
		panes: Object.fromEntries(
			panes.map((pane, i) => [`${id}-${i}`, { id: `${id}-${i}`, ...pane }]),
		),
	}) as unknown as Tab<PaneViewerData>;

const page = { kind: "page", data: { slug: "a" } };
const listed = { kind: "pages-list", data: { page: { slug: "b" } } };
const own = { kind: "fleet-page", data: { page: "fp-1" } };

describe("pagesToPreload", () => {
	test("takes the page tabs that aren't on screen, the newest first", () => {
		const tabs = [
			tab("p1", own),
			tab("w1", page),
			tab("w2", listed),
			tab("p2", own),
		];
		expect(pagesToPreload(tabs, "p2")).toEqual(["w2", "w1", "p1"]);
	});

	test("leaves out the list with no page open, every other kind, and a page beside another pane", () => {
		const tabs = [
			tab("list", { kind: "pages-list", data: { kind: "pages-list" } }),
			tab("b", { kind: "browser" }),
			tab("both", own, { kind: "terminal" }),
			tab("empty"),
		];
		expect(pagesToPreload(tabs, null)).toEqual([]);
	});
});
