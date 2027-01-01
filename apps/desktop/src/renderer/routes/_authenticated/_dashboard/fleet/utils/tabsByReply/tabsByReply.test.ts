import { describe, expect, test } from "bun:test";
import type { Tab } from "@superset/panes";
import type { PaneViewerData } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import type { FleetSaid } from "shared/types/fleet-said";
import { lastReply, missingSites, tabsByReply, waitingPage } from ".";

const at = (minute: number) => Date.UTC(2026, 0, 1, 0, minute);

function tab(
	id: string,
	createdAt: number,
	...panes: [kind: string, data: object][]
): Tab<PaneViewerData> {
	const byId = Object.fromEntries(
		panes.map(([kind, data], index) => [
			`${id}-${index}`,
			{ id: `${id}-${index}`, kind, data: data as PaneViewerData },
		]),
	);
	return {
		id,
		createdAt,
		activePaneId: `${id}-0`,
		layout: { type: "pane", paneId: `${id}-0` },
		panes: byId,
	};
}
const pageTab = (page: string) => tab(page, at(0), ["fleet-page", { page }]);
const siteTab = (id: string, url: string, linkedAs?: string) =>
	tab(id, at(0), ["browser", { url, linkedAs }]);
const listed = (page: string, minute: number, title = `The ${page} page`) => ({
	page,
	title,
	latest: 1,
	updatedAt: new Date(at(minute)).toISOString(),
});
const said = (line: string, more: Partial<FleetSaid> = {}): FleetSaid => ({
	kind: "stop",
	at: at(30),
	askedAt: at(20),
	line,
	asked: "",
	...more,
});
const ids = (tabs: { id: string }[]) => tabs.map(({ id }) => id);

const CORE = { title: "Core", url: "https://core.example.com/" };
const DAY = { title: "Timeline", url: "https://day.example.com/a" };

describe("tabsByReply", () => {
	const pages = [listed("old", 1), listed("mid", 5), listed("new", 9)];
	const tabs = [pageTab("old"), pageTab("mid"), pageTab("new")];

	test("with no reply known, the newest is at the right end", () => {
		expect(ids(tabsByReply(tabs, pages, null))).toEqual(["old", "mid", "new"]);
	});

	test("the reply's sites end the row, the first one last, after the page it names", () => {
		const reply = lastReply(
			said("Done: it is on the old page.", { links: [CORE, DAY] }),
		);
		const all = [
			...tabs,
			siteTab("day", DAY.url),
			siteTab("core", "https://core.example.com"),
		];
		expect(ids(tabsByReply(all, pages, reply))).toEqual([
			"mid",
			"new",
			"old",
			"day",
			"core",
		]);
	});

	test("a page its turn put up counts as named, and one from after it doesn't", () => {
		const reply = lastReply(said("Done: shipped."));
		const now = [listed("old", 25), listed("mid", 5), listed("new", 40)];
		expect(ids(tabsByReply(tabs, now, reply))).toEqual(["mid", "new", "old"]);
	});

	test("the page that waits on the user is at the right end, past the sites", () => {
		const reply = lastReply(
			said("Review: is the mid page right?", { links: [CORE] }),
		);
		const all = [...tabs, siteTab("core", CORE.url)];
		expect(ids(tabsByReply(all, pages, reply))).toEqual([
			"old",
			"new",
			"core",
			"mid",
		]);
	});

	test("a file the user opened takes its place by when the user opened it", () => {
		const file = tab("file", at(6), ["file", { filePath: "/a.ts" }]);
		expect(ids(tabsByReply([...tabs, file], pages, null))).toEqual([
			"old",
			"mid",
			"file",
			"new",
		]);
	});
});

describe("waitingPage", () => {
	const pages = [listed("plan", 25), listed("mock", 22), listed("old", 1)];

	test("the page named, else the newest its turn put up", () => {
		expect(waitingPage(lastReply(said("Quick: the mock page?")), pages)).toBe(
			"mock",
		);
		expect(waitingPage(lastReply(said("Review: is it small?")), pages)).toBe(
			"plan",
		);
	});

	test("none once the user answered, when it is done, or with no page from its turn", () => {
		const line = "Review: is it small?";
		expect(waitingPage(lastReply(said(line, { kind: "submit" })), pages)).toBe(
			null,
		);
		expect(waitingPage(lastReply(said("Done: the plan page.")), pages)).toBe(
			null,
		);
		expect(waitingPage(lastReply(said(line)), [listed("old", 1)])).toBe(null);
		expect(
			waitingPage(lastReply(said(line, { askedAt: undefined })), pages),
		).toBe(null);
	});
});

test("only a site with no tab is missing, also after its address moved on", () => {
	const reply = lastReply(said("Done: both.", { links: [CORE, DAY] }));
	if (!reply) throw new Error("no reply");
	expect(missingSites([], reply)).toEqual([CORE, DAY]);
	expect(
		missingSites(
			[siteTab("core", "https://www.core.example.com/home", CORE.url)],
			reply,
		),
	).toEqual([DAY]);
});
