import { describe, expect, test } from "bun:test";
import { newestPageTab } from "./newestPage";

const tab = (page: string, revision?: number) => ({
	tabId: `tab-${page}`,
	paneId: `pane-${page}`,
	page,
	revision,
});
const listed = (page: string, latest: number, minute: number) => ({
	page,
	title: page,
	latest,
	updatedAt: new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString(),
});

describe("newestPageTab", () => {
	const tabs = [tab("plan"), tab("mock")];

	test("the page updated last comes forward when the user hasn't seen it", () => {
		const pages = [listed("plan", 2, 5), listed("mock", 1, 1)];
		expect(newestPageTab(tabs, pages, { plan: 1, mock: 1 })?.tabId).toBe(
			"tab-plan",
		);
	});

	test("nothing moves when the user has seen the newest, even with an older one unread", () => {
		const pages = [listed("plan", 2, 5), listed("mock", 3, 1)];
		expect(newestPageTab(tabs, pages, { plan: 2, mock: 1 })).toBeNull();
	});

	test("a page the user keeps on an older version stays where it is", () => {
		const pages = [listed("plan", 3, 5)];
		const pinned = { ...tab("plan", 1), isPinned: true };
		expect(newestPageTab([pinned], pages, { plan: 2 })).toBeNull();
		expect(
			newestPageTab([{ ...pinned, revision: 3 }], pages, { plan: 2 })?.latest,
		).toBe(3);
	});

	test("with no record yet, the version the tab was left on counts as seen", () => {
		const pages = [listed("plan", 4, 5)];
		expect(newestPageTab([tab("plan", 4)], pages, {})).toBeNull();
		expect(newestPageTab([tab("plan", 3)], pages, {})?.latest).toBe(4);
	});
});
