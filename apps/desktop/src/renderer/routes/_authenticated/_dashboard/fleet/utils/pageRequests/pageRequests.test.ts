import { describe, expect, test } from "bun:test";
import type { WorkspaceState } from "@superset/panes";
import { pageShowing, requestsToApply } from "./pageRequests";

function sidebar(kind: string | null): WorkspaceState<unknown> {
	if (!kind) return { version: 1, tabs: [], activeTabId: null };
	return {
		version: 1,
		activeTabId: "t",
		tabs: [
			{
				id: "t",
				createdAt: 0,
				activePaneId: "p",
				layout: { type: "pane", paneId: "p" },
				panes: { p: { id: "p", kind, data: {} } },
			},
		],
	};
}

describe("pageShowing", () => {
	test("an open sidebar on a page or the Pages list", () => {
		expect(pageShowing({ open: true, sidebar: sidebar("pages-list") })).toBe(
			true,
		);
		expect(pageShowing({ open: true, sidebar: sidebar("page") })).toBe(true);
		expect(pageShowing({ open: true, sidebar: sidebar("fleet-page") })).toBe(
			true,
		);
	});

	test("a closed sidebar, another pane, or no sidebar layout", () => {
		expect(pageShowing({ open: false, sidebar: sidebar("page") })).toBe(false);
		expect(pageShowing({ open: true, sidebar: sidebar("files") })).toBe(false);
		expect(pageShowing({ open: true, sidebar: sidebar(null) })).toBe(false);
		expect(pageShowing({ open: true, sidebar: undefined })).toBe(false);
	});
});

describe("requestsToApply", () => {
	test("a workspace with no layout here waits; one with a layout opens", () => {
		const { apply, wait } = requestsToApply(
			[
				{ workspaceId: "a", slug: "x", at: 1 },
				{ workspaceId: "b", slug: null, at: 2 },
			],
			(id) => id === "a",
		);
		expect(apply.map((r) => r.workspaceId)).toEqual(["a"]);
		expect(wait.map((r) => r.workspaceId)).toEqual(["b"]);
	});

	test("the newest request for a workspace replaces an older one", () => {
		const { apply } = requestsToApply(
			[
				{ workspaceId: "a", slug: "new", at: 5 },
				{ workspaceId: "a", slug: "old", at: 3 },
			],
			() => true,
		);
		expect(apply).toEqual([{ workspaceId: "a", slug: "new", at: 5 }]);
	});

	test("a held private request loses to a newer cloud one, and the reverse", () => {
		const held = { workspaceId: "a", page: "fp-1", revision: 2, at: 4 };
		const cloud = { workspaceId: "a", slug: "plan", at: 5 };
		expect(requestsToApply([held, cloud], () => true).apply).toEqual([cloud]);
		const newer = { ...held, at: 6 };
		expect(requestsToApply([newer, cloud], () => true).apply).toEqual([newer]);
	});
});
