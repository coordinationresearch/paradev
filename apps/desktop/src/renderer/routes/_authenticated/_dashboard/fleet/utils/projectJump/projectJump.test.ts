import { describe, expect, test } from "bun:test";
import { HOTKEYS_REGISTRY } from "renderer/hotkeys/registry";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { collectSelectableWorkspaceIds } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/collectSelectableWorkspaceIds";
import {
	makeProject,
	makeSection,
	makeWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/testProjectFixtures";
import { pickProjectJump } from "./projectJump";

/** A project whose folders are written "name:id,id", with "-" first for a collapsed one. */
const project = (
	id: string,
	folders: string[],
	isCollapsed = false,
): DashboardSidebarProject =>
	makeProject({
		id,
		name: id,
		isCollapsed,
		children: folders.map((text) => {
			const [name, ids] = text.replace(/^-/u, "").split(":") as [
				string,
				string,
			];
			return {
				type: "section",
				section: makeSection({
					id: `${id}-${name}`,
					name,
					isCollapsed: text.startsWith("-"),
					workspaces: ids
						.split(",")
						.filter(Boolean)
						.map((row) => makeWorkspace({ id: row, name: row })),
				}),
			};
		}),
	});

const jump = (
	projects: DashboardSidebarProject[],
	from: string | null,
	direction: 1 | -1,
	last: Record<string, string> = {},
) => {
	const onScreen = collectSelectableWorkspaceIds(projects);
	return pickProjectJump(
		projects,
		from,
		direction,
		(id) => onScreen.has(id),
		(id) => last[id],
	);
};

const open = [
	project("a", ["quick:a1,a2", "done:a3"]),
	project("b", ["quick:b1", "done:b2"]),
	project("c", ["quick:c1"]),
];

describe("pickProjectJump", () => {
	test("opens the first row of the next or previous project", () => {
		expect(jump(open, "a", 1)).toBe("b1");
		expect(jump(open, "c", -1)).toBe("b1");
	});

	test("returns to the workspace last open in the project", () => {
		expect(jump(open, "b", -1, { a: "a3", b: "b2" })).toBe("a3");
		expect(jump(open, "a", 1, { a: "a3", b: "b2" })).toBe("b2");
	});

	test("opens the first row when the last one is off screen or gone", () => {
		const projects = [
			project("a", ["quick:a1,a2", "-done:a3"]),
			open[1] as DashboardSidebarProject,
		];
		expect(jump(projects, "b", -1, { a: "a3" })).toBe("a1");
		expect(jump(projects, "b", -1, { a: "closed" })).toBe("a1");
	});

	test("returns to a row behind Show N more only once it's opened", () => {
		const ids = Array.from({ length: 12 }, (_, i) => `a${i}`);
		const projects = [
			project("a", [`quick:${ids.join(",")}`]),
			open[1] as DashboardSidebarProject,
		];
		expect(jump(projects, "b", -1, { a: "a9" })).toBe("a9");
		expect(jump(projects, "b", -1, { a: "a10" })).toBe("a0");
		const onScreen = collectSelectableWorkspaceIds(
			projects,
			new Set(["a-quick"]),
		);
		expect(
			pickProjectJump(
				projects,
				"b",
				-1,
				(id) => onScreen.has(id),
				() => "a10",
			),
		).toBe("a10");
	});

	test("wraps at both ends", () => {
		expect(jump(open, "c", 1)).toBe("a1");
		expect(jump(open, "a", -1)).toBe("c1");
	});

	test("passes over a collapsed project", () => {
		const projects = [
			open[0] as DashboardSidebarProject,
			project("b", ["quick:b1"], true),
			open[2] as DashboardSidebarProject,
		];
		expect(jump(projects, "a", 1)).toBe("c1");
		expect(jump(projects, "c", -1)).toBe("a1");
	});

	test("passes over collapsed and empty folders, and a project with no others", () => {
		const projects = [
			open[0] as DashboardSidebarProject,
			project("b", ["-quick:b1", "-done:b2"]),
			project("c", ["-quick:c1", "grill:", "done:c2"]),
		];
		expect(jump(projects, "a", 1)).toBe("c2");
	});

	test("leaves a collapsed project from its own place in the list", () => {
		const projects = [
			open[0] as DashboardSidebarProject,
			project("b", ["quick:b1"], true),
			open[2] as DashboardSidebarProject,
		];
		expect(jump(projects, "b", 1)).toBe("c1");
		expect(jump(projects, "b", -1)).toBe("a1");
	});

	test("starts at the near end from a workspace in no project shown", () => {
		expect(jump(open, null, 1)).toBe("a1");
		expect(jump(open, null, -1)).toBe("c1");
	});

	test("stays put when no other project has a row on screen", () => {
		expect(jump([open[0] as DashboardSidebarProject], "a", 1)).toBeNull();
		expect(jump([], null, -1)).toBeNull();
	});
});

test("⌘⇧↑ and ⌘⇧↓ belong to the project jump alone", () => {
	const taken = Object.entries(HOTKEYS_REGISTRY).flatMap(([id, { key }]) =>
		key.mac === "meta+shift+up" || key.mac === "meta+shift+down" ? [id] : [],
	);
	expect(taken).toEqual(["PREV_PROJECT", "NEXT_PROJECT"]);
});
