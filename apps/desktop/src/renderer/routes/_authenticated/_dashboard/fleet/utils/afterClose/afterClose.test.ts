import { describe, expect, test } from "bun:test";
import type { DashboardSidebarProjectChild } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { collectSelectableWorkspaceIds } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/collectSelectableWorkspaceIds";
import {
	makeProject,
	makeSection,
	makeWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/testProjectFixtures";
import {
	fleetShownRows,
	pickAfterClose,
	pickCopyAfterClose,
	type ShownRow,
} from "./afterClose";

const row = (id: string): DashboardSidebarProjectChild => ({
	type: "workspace",
	workspace: makeWorkspace({ id, name: id }),
});
const folder = (
	name: string,
	ids: string[],
	isCollapsed = false,
): DashboardSidebarProjectChild => ({
	type: "section",
	section: makeSection({
		id: name,
		name,
		isCollapsed,
		workspaces: ids.map((id) => makeWorkspace({ id, name: id })),
	}),
});

/**
 * Rows written as "project/id" or "project/folder/id", with a trailing "-" for
 * a folded row.
 */
const rows = (...names: string[]): ShownRow[] =>
	names.map((name) => {
		const parts = name.replace(/-$/u, "").split("/");
		return {
			id: parts.at(-1) as string,
			projectId: parts[0] as string,
			folderId: parts.length === 3 ? (parts[1] as string) : null,
			folded: name.endsWith("-"),
		};
	});
const pick = (shown: ShownRow[], removed: string, gone: string[] = []) =>
	pickAfterClose(shown, removed, (id) => !gone.includes(id));

describe("fleetShownRows", () => {
	test("marks the rows that aren't on screen as folded", () => {
		const projects = [
			makeProject({
				id: "fleet",
				name: "Fleet",
				children: [
					folder("✋ quick", ["q1"]),
					folder("🏃 running", ["r1", "r2"], true),
					row("loose"),
				],
			}),
			makeProject({
				id: "core",
				name: "Core",
				isCollapsed: true,
				children: [folder("✋ quick", ["c1"]), row("c2")],
			}),
		];
		const shown = fleetShownRows(
			projects,
			collectSelectableWorkspaceIds(projects),
		);
		expect(shown).toEqual([
			{ id: "q1", projectId: "fleet", folderId: "✋ quick", folded: false },
			{ id: "r1", projectId: "fleet", folderId: "🏃 running", folded: true },
			{ id: "r2", projectId: "fleet", folderId: "🏃 running", folded: true },
			{ id: "loose", projectId: "fleet", folderId: null, folded: false },
			{ id: "c1", projectId: "core", folderId: "✋ quick", folded: true },
			{ id: "c2", projectId: "core", folderId: null, folded: true },
		]);
	});
});

describe("pickAfterClose", () => {
	test("goes up within its folder first", () => {
		expect(pick(rows("a/done/d1", "a/done/d2", "a/done/d3"), "d2")).toBe("d1");
	});

	test("goes down in its folder before up into the folder above", () => {
		const shown = rows("a/review/v1", "a/done/d1", "a/done/d2", "a/done/d3");
		expect(pick(shown, "d1")).toBe("d2");
		expect(pick(shown, "d1", ["d2"])).toBe("d3");
	});

	test("goes up into the folder above once its own has no open row", () => {
		const shown = rows("a/review/v1", "a/done/d1", "a/done/d2", "a/later/l1");
		expect(pick(shown, "d1", ["d2"])).toBe("v1");
	});

	test("the same folder in another project is a different folder", () => {
		expect(pick(rows("a/review/v1", "a/done/d1", "b/done/e1"), "d1")).toBe(
			"v1",
		);
		expect(pick(rows("a/done/d1", "b/review/v1", "b/done/e1"), "v1")).toBe(
			"e1",
		);
	});

	test("a row in no folder goes up the project, not to the next loose row", () => {
		expect(pick(rows("a/review/v1", "a/l1", "a/l2"), "l1")).toBe("v1");
	});

	test("skips a collapsed folder above and keeps going up the project", () => {
		expect(
			pick(rows("a/pin/p1", "a/run/r1-", "a/run/r2-", "a/quick/q1"), "q1"),
		).toBe("p1");
	});

	test("goes down when nothing is open above it in its project", () => {
		expect(pick(rows("a/q1", "a/q2"), "q1")).toBe("q2");
		expect(pick(rows("a/r1-", "a/q1", "a/q2"), "q1")).toBe("q2");
	});

	test("never goes down into a collapsed folder", () => {
		expect(pick(rows("a/q1", "a/r1-", "a/r2-", "a/d1"), "q1")).toBe("d1");
	});

	test("goes down to the next project before up into the one above", () => {
		expect(pick(rows("a/a1", "b/b1", "c/c1"), "b1")).toBe("c1");
	});

	test("skips a collapsed project below", () => {
		expect(pick(rows("a/a1", "b/b1", "c/c1-", "d/d1"), "b1")).toBe("d1");
	});

	test("goes up into the project above when nothing is open below", () => {
		expect(pick(rows("a/a1", "a/a2", "b/b1", "c/c1-"), "b1")).toBe("a2");
	});

	test("passes over rows that can't be opened", () => {
		expect(pick(rows("a/q1", "a/q2", "a/q3"), "q3", ["q2"])).toBe("q1");
	});

	test("is null when the row isn't shown or nothing open is left", () => {
		expect(pick(rows("a/q1"), "zz")).toBeNull();
		expect(pick(rows("a/q1", "a/r1-", "b/b1-"), "q1")).toBeNull();
	});

	test("a closed row inside a collapsed folder still moves to an open row", () => {
		expect(pick(rows("a/q1", "a/r1-", "a/r2-"), "r1")).toBe("q1");
	});
});

describe("pickCopyAfterClose", () => {
	const queue = ["a", "b", "c", "d"];
	const close = (id: string, index = -1, gone: string[] = []) =>
		pickCopyAfterClose(queue, id, index, (row) => !gone.includes(row));

	test("goes to the row above in the section, else the one below", () => {
		expect(close("c")).toBe("b");
		expect(close("c", -1, ["b"])).toBe("a");
		expect(close("a")).toBe("b");
		expect(close("b", -1, ["a", "c"])).toBe("d");
	});

	test("goes on from where a row was once it has left the section", () => {
		expect(close("answered", 2)).toBe("b");
		expect(close("answered", 0)).toBe("a");
	});

	test("is null when the section has nothing else to open", () => {
		expect(close("answered")).toBeNull();
		expect(pickCopyAfterClose(["a"], "a", 0, () => true)).toBeNull();
	});
});
