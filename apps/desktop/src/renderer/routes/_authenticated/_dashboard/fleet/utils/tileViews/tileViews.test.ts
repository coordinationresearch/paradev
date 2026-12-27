import { describe, expect, test } from "bun:test";
import type { WorkspaceState } from "@superset/panes";
import type { PaneViewerData } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import {
	flippedView,
	listTileViews,
	openingView,
	steppedView,
	viewPane,
} from "./tileViews";

const layout = (
	...panes: { id: string; kind: string; data: unknown }[]
): WorkspaceState<PaneViewerData> =>
	({
		version: 1,
		activeTabId: null,
		tabs: panes.map((pane) => ({
			id: `tab-${pane.id}`,
			activePaneId: pane.id,
			panes: { [pane.id]: pane },
		})),
	}) as unknown as WorkspaceState<PaneViewerData>;

const right = layout(
	{ id: "agents", kind: "agents", data: { kind: "agents" } },
	{ id: "p1", kind: "fleet-page", data: { page: "old" } },
	{ id: "p2", kind: "page", data: { slug: "spec", title: "Spec" } },
	{
		id: "b1",
		kind: "browser",
		data: { url: "https://example.com/a", engine: "core" },
	},
	{ id: "b2", kind: "browser", data: { url: "about:blank" } },
);
const privatePages = [
	{ page: "older", title: "Older", updatedAt: "2026-12-01T00:00:00Z" },
	{ page: "new", title: "Newest", updatedAt: "2026-12-03T00:00:00Z" },
	{ page: "old", title: "Old", updatedAt: "2026-12-02T00:00:00Z" },
];
const list = (...keep: string[]) =>
	listTileViews({
		layouts: [right, layout()],
		privatePages,
		cloudPages: [],
		isWhole: { private: true, cloud: true },
		keep,
	});

describe("tile views", () => {
	test("the chat, then the newest page and the open ones, then the websites", () => {
		expect(list().map((view) => view.key)).toEqual([
			"chat",
			"private:new",
			"private:old",
			"cloud:spec",
			"site:b1",
		]);
	});

	test("the page on screen stays when a newer one is published", () => {
		expect(list("private:older")).toContainEqual({
			kind: "page",
			key: "private:older",
			title: "Older",
			source: { kind: "private", page: "older" },
		});
	});

	test("the page a flip goes back to stays while the chat is on screen", () => {
		const views = list("chat", "private:older");
		expect(flippedView(views, "chat", "private:older").key).toBe(
			"private:older",
		);
	});

	test("a deleted page isn't kept, and one a list doesn't reach is", () => {
		const keysKept = (isWhole: boolean) =>
			listTileViews({
				layouts: [],
				privatePages: [],
				cloudPages: [],
				isWhole: { private: isWhole, cloud: isWhole },
				keep: ["private:gone", "cloud:gone"],
			}).map((view) => view.key);
		expect(keysKept(true)).toEqual(["chat"]);
		expect(keysKept(false)).toEqual(["chat", "private:gone", "cloud:gone"]);
	});

	test("a session never opened in this window still has its newest page", () => {
		const views = listTileViews({
			layouts: [undefined, undefined],
			privatePages: [],
			cloudPages: [
				{ id: "1", slug: "a", title: "A", updatedAt: "2026-12-01T00:00:00Z" },
			],
			isWhole: { private: true, cloud: true },
			keep: [],
		});
		expect(views.map((view) => view.key)).toEqual(["chat", "cloud:a"]);
	});

	test("Review and Peek open on the page, the rest on the chat", () => {
		expect(openingView(list(), "review").key).toBe("private:new");
		expect(openingView(list(), "peek").key).toBe("private:new");
		expect(openingView(list(), "quick").key).toBe("chat");
		expect(openingView([{ kind: "chat", key: "chat" }], "review").key).toBe(
			"chat",
		);
	});

	test("arrows wrap at both ends", () => {
		expect(steppedView(list(), "chat", -1).key).toBe("site:b1");
		expect(steppedView(list(), "site:b1", 1).key).toBe("chat");
		expect(steppedView(list(), "chat", 1).key).toBe("private:new");
	});

	test("the flip goes back to the page or website the user had there last", () => {
		expect(flippedView(list(), "chat", "site:b1").key).toBe("site:b1");
		expect(flippedView(list(), "chat", "site:closed").key).toBe("private:new");
		expect(flippedView(list(), "site:b1", null).key).toBe("chat");
	});

	test("finds the tab that holds a view", () => {
		expect(viewPane(right, "private:old")).toBe("p1");
		expect(viewPane(right, "site:b1")).toBe("b1");
		expect(viewPane(right, "private:new")).toBeNull();
	});
});
