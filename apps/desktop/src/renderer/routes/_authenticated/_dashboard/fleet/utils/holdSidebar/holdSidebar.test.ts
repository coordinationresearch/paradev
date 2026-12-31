import { describe, expect, test } from "bun:test";
import type {
	DashboardSidebarProject,
	DashboardSidebarProjectChild,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import {
	makeProject,
	makeSection,
	makeWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/testProjectFixtures";
import { holdRows, holdSidebar } from "./holdSidebar";
import { isOffSidebar } from "./useSidebarHold";

/** A row's id is its first word, so a renamed row stays the same row. */
const workspace = (name: string) =>
	makeWorkspace({ id: name.split(" ")[0] as string, name });
const row = (name: string): DashboardSidebarProjectChild => ({
	type: "workspace",
	workspace: workspace(name),
});
const folder = (
	name: string,
	rows: string[],
	extra: { isCollapsed?: boolean } = {},
): DashboardSidebarProjectChild => ({
	type: "section",
	section: makeSection({
		id: name,
		name,
		workspaces: rows.map(workspace),
		...extra,
	}),
});
const project = (children: DashboardSidebarProjectChild[], id = "p") =>
	makeProject({ id, name: id, children });

/** The sidebar as text: "folder: a b", loose rows as "· a". */
function shown(projects: DashboardSidebarProject[]): string[] {
	return projects.flatMap((entry) =>
		entry.children.map((child) =>
			child.type === "section"
				? `${child.section.name}: ${child.section.workspaces.map((ws) => ws.name).join(", ")}`
				: `· ${child.workspace.name}`,
		),
	);
}

describe("holdSidebar", () => {
	test("with nothing held, the sorted sidebar shows as it is", () => {
		const next = [project([folder("✋ quick", ["a", "b"])])];
		expect(holdSidebar(null, next)).toBe(next);
	});

	test("rows keep their places when the sort would swap them", () => {
		const held = [project([folder("🔍 peek", ["a 🟢 5m", "b 🟢 9m"])])];
		const next = [project([folder("🔍 peek", ["b 🟢 1m", "a 🟢 4m"])])];
		expect(shown(holdSidebar(held, next))).toEqual([
			"🔍 peek: a 🟢 4m, b 🟢 1m",
		]);
	});

	test("a row the data moved to another folder stays in its folder", () => {
		const held = [
			project([folder("🏃 running", ["a", "b"]), folder("✅ done", ["c"])]),
		];
		const next = [
			project([
				folder("🏃 running", ["b"]),
				folder("✅ done", ["a ⏳ 1m", "c"]),
			]),
		];
		expect(shown(holdSidebar(held, next))).toEqual([
			"🏃 running: a ⏳ 1m, b",
			"✅ done: c",
		]);
	});

	test("a new row appears at its sorted place, a closed row disappears", () => {
		const held = [project([folder("✋ quick", ["a", "b", "c"])])];
		const next = [project([folder("✋ quick", ["c", "new", "a"])])];
		expect(shown(holdSidebar(held, next))).toEqual(["✋ quick: a, c, new"]);
		const first = [project([folder("✋ quick", ["new", "c", "a"])])];
		expect(shown(holdSidebar(held, first))).toEqual(["✋ quick: new, a, c"]);
	});

	test("a new folder comes in after the folder it follows", () => {
		const held = [
			project([folder("✋ quick", ["a"]), folder("🏃 running", ["b"])]),
		];
		const next = [
			project([
				folder("✋ quick", ["a"]),
				folder("👀 review", ["c"]),
				folder("🏃 running", ["b"]),
			]),
		];
		expect(shown(holdSidebar(held, next))).toEqual([
			"✋ quick: a",
			"👀 review: c",
			"🏃 running: b",
		]);
	});

	test("a folder the data emptied keeps the rows it shows, and empties as they close", () => {
		const held = [project([folder("👀 review", ["a"]), folder("✅ done", [])])];
		const moved = [project([folder("✅ done", ["a"])])];
		expect(shown(holdSidebar(held, moved))).toEqual([
			"👀 review: a",
			"✅ done: ",
		]);
		expect(shown(holdSidebar(held, [project([])]))).toEqual([]);
	});

	test("loose rows hold too, and a folder's collapse comes from the data", () => {
		const held = [project([row("x"), folder("✋ quick", ["a", "b"])])];
		const next = [
			project([folder("✋ quick", ["b", "a", "x"], { isCollapsed: true })]),
		];
		const result = holdSidebar(held, next);
		expect(shown(result)).toEqual(["· x", "✋ quick: a, b"]);
		const quick = result[0]?.children[1];
		expect(quick?.type === "section" && quick.section.isCollapsed).toBe(true);
	});

	test("projects come from the data, and a project new to it shows sorted", () => {
		const held = [project([folder("✋ quick", ["a", "b"])], "p")];
		const fresh = project([folder("✋ quick", ["d", "c"])], "q");
		const next = [fresh, project([folder("✋ quick", ["b", "a"])], "p")];
		const result = holdSidebar(held, next);
		expect(result[0]).toBe(fresh);
		expect(shown(result)).toEqual(["✋ quick: d, c", "✋ quick: a, b"]);
	});

	test("a project the data already shows the held way keeps its identity", () => {
		const held = [project([folder("✋ quick", ["a", "b"])])];
		const next = [project([folder("✋ quick", ["a", "b"])])];
		expect(holdSidebar(held, next)).toBe(next);
	});

	test("holding its own output again changes nothing", () => {
		const held = [project([folder("🔍 peek", ["a", "b"]), row("x")])];
		const next = [project([row("x"), folder("🔍 peek", ["b", "a", "c"])])];
		const once = holdSidebar(held, next);
		expect(shown(holdSidebar(once, next))).toEqual(shown(once));
	});
});

describe("isOffSidebar", () => {
	const at = (inSidebar: boolean, inMenu: boolean) =>
		isOffSidebar(
			{ closest: () => (inMenu ? ({} as Element) : null) },
			{
				contains: () => inSidebar,
			},
		);

	test("only past the sidebar and its open menus", () => {
		expect(at(true, false)).toBe(false);
		expect(at(false, true)).toBe(false);
		expect(at(false, false)).toBe(true);
	});
});

describe("holdRows", () => {
	const rows = (...ids: string[]) => ids.map((id) => ({ id }));

	test("is the next order with nothing held", () => {
		const next = rows("b", "a");
		expect(holdRows(null, next)).toBe(next);
	});

	test("keeps places, drops a row that left and adds a new one in order", () => {
		const next = rows("c", "new", "a");
		const held = holdRows(rows("a", "b", "c"), next);
		expect(held.map(({ id }) => id)).toEqual(["a", "c", "new"]);
		expect(held[0]).toBe(next[2] as { id: string });
	});
});
