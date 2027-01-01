import { describe, expect, test } from "bun:test";
import { newestPageTab, withShown } from "./newestPage";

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

describe("a tab on a publish with no number yet", () => {
	const PUBLISH = `pub-${"b".repeat(32)}`;
	const tabs = [tab("mock"), { ...tab("plan"), publish: PUBLISH }];
	const minute = (n: number) => Date.UTC(2026, 0, 1, 0, n);
	const seenAt = (n: number) => ({
		plan: { publish: PUBLISH, at: minute(n) },
	});

	test("comes forward until the user has seen it, though the list has no version of it", () => {
		const pages = [listed("mock", 2, 5)];
		expect(newestPageTab(tabs, pages, {}, {})).toMatchObject({
			tabId: "tab-plan",
			version: PUBLISH,
		});
	});

	test("once seen, only a page updated after that comes forward", () => {
		const pages = [listed("mock", 2, 5)];
		expect(newestPageTab(tabs, pages, { mock: 1 }, seenAt(6))).toBeNull();
		expect(newestPageTab(tabs, pages, { mock: 1 }, seenAt(4))?.tabId).toBe(
			"tab-mock",
		);
	});

	test("one that never loads holds no later page back once it was in front", () => {
		const shownAt = new Map([[`plan:${PUBLISH}`, minute(6)]]);
		const queued = withShown({}, tabs, shownAt);
		const next = (n: number) =>
			newestPageTab(tabs, [listed("mock", 2, n)], { mock: 1 }, queued);
		expect(next(5)).toBeNull();
		expect(next(7)?.tabId).toBe("tab-mock");
		expect(withShown(seenAt(4), tabs, shownAt)).toEqual(seenAt(4));
	});

	test("one the user picked himself holds no other page back while it doesn't load", () => {
		const picked = { ...tab("plan"), publish: PUBLISH, isPinned: true };
		const both = [picked, tab("mock")];
		const pages = [listed("mock", 2, 5)];
		expect(newestPageTab(both, pages, { mock: 1 }, {})?.tabId).toBe("tab-mock");
		expect(newestPageTab(both, pages, { mock: 1 }, seenAt(6))).toBeNull();
	});

	test("isn't new when its number comes before its pane has it", () => {
		const pages = [listed("plan", 3, 9)];
		expect(newestPageTab(tabs, pages, { plan: 2 }, seenAt(6))).toBeNull();
	});
});

describe("newestPageTab", () => {
	const tabs = [tab("plan"), tab("mock")];

	test("the page updated last comes forward when the user hasn't seen it", () => {
		const pages = [listed("plan", 2, 5), listed("mock", 1, 1)];
		expect(newestPageTab(tabs, pages, { plan: 1, mock: 1 }, {})?.tabId).toBe(
			"tab-plan",
		);
	});

	test("nothing moves when the user has seen the newest, even with an older one unread", () => {
		const pages = [listed("plan", 2, 5), listed("mock", 3, 1)];
		expect(newestPageTab(tabs, pages, { plan: 2, mock: 1 }, {})).toBeNull();
	});

	test("a page the user keeps on an older version stays where it is", () => {
		const pages = [listed("plan", 3, 5)];
		const pinned = { ...tab("plan", 1), isPinned: true };
		expect(newestPageTab([pinned], pages, { plan: 2 }, {})).toBeNull();
		expect(
			newestPageTab([{ ...pinned, revision: 3 }], pages, { plan: 2 }, {})
				?.version,
		).toBe(3);
	});

	test("with no record yet, the version the tab was left on counts as seen", () => {
		const pages = [listed("plan", 4, 5)];
		expect(newestPageTab([tab("plan", 4)], pages, {}, {})).toBeNull();
		expect(newestPageTab([tab("plan", 3)], pages, {}, {})?.version).toBe(4);
	});
});
