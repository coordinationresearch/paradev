import { expect, test } from "bun:test";
import { createPaneLinks, type PaneLink } from "./paneLinks";

const link = (over: Partial<PaneLink> = {}): PaneLink => ({
	workspaceId: "w",
	phase: "waiting",
	since: 100,
	savedAt: 10,
	wasLive: false,
	...over,
});

test("one pane's link is the workspace's, and goes away with it", () => {
	const links = createPaneLinks();
	const takeBack = links.report("a", link());
	expect(links.of("w")).toEqual({
		phase: "waiting",
		since: 100,
		savedAt: 10,
		wasLive: false,
		copies: 1,
	});
	expect(links.of("other")).toBeNull();
	expect(links.has("a")).toBe(true);
	expect(links.has("b")).toBe(false);
	takeBack();
	expect(links.of("w")).toBeNull();
});

test("several panes: the longest wait, and no single age", () => {
	const links = createPaneLinks();
	links.report("a", link({ phase: "catching-up", since: 200 }));
	links.report("b", link({ since: 300, savedAt: 20, wasLive: true }));
	expect(links.of("w")).toEqual({
		phase: "waiting",
		since: 200,
		savedAt: null,
		wasLive: true,
		copies: 2,
	});
});

test("a pane with nothing on screen leaves the other's age", () => {
	const links = createPaneLinks();
	links.report("a", link({ savedAt: null }));
	links.report("b", link({ savedAt: 20 }));
	expect(links.of("w")?.savedAt).toBe(20);
});

test("taking back an old report keeps the pane's newer one", () => {
	const links = createPaneLinks();
	const takeBackOld = links.report("a", link());
	links.report("a", link({ phase: "catching-up" }));
	takeBackOld();
	expect(links.of("w")?.phase).toBe("catching-up");
});
