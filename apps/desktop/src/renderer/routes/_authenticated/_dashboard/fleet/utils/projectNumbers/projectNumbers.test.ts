import { describe, expect, test } from "bun:test";
import type { DashboardSidebarProjectChild } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import {
	makeProject,
	makeSection,
	makeWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/testProjectFixtures";
import { numberIds, numberProjects, pickNumberTarget } from "./projectNumbers";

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
const project = (id: string, children = [row(`${id}1`)]) =>
	makeProject({ id, name: id, children });

describe("numberProjects", () => {
	test("numbers the first five drawn that have a session", () => {
		const ids = [..."abcdefghijkl"];
		const projects = ids.map((id) => project(id, id === "b" ? [] : undefined));
		const numbered = numberProjects(projects, ({ id }) => id !== "d");
		expect(numbered.map(({ id }) => id).join("")).toBe("acefg");
	});

	test("numbers the ones with work in progress first, and quiet ones after", () => {
		const projects = [
			project("a"),
			project("b", [folder("✋ quick", ["b1"])]),
			project("c", [folder("✅ done", ["c1"])]),
			project("d", [folder("🏃 running", ["d1"])]),
		];
		const numbered = numberProjects(projects, () => true);
		expect(numbered.map(({ id }) => id).join("")).toBe("bdac");
	});
});

describe("numberIds", () => {
	const projects = [..."abcde"].map((id) => ({ id }));

	test("puts the sections above the projects first and Sessions last", () => {
		expect(numberIds(projects, () => true)).toEqual([
			"priority",
			"recent",
			"queue",
			..."abcde",
			"sessions",
		]);
	});

	test("a section with no rows leaves its number unused, so no other moves", () => {
		expect(
			numberIds(projects.slice(0, 2), (section) => section === "recent"),
		).toEqual([null, "recent", null, "a", "b", null, null, null, null]);
	});
});

describe("pickNumberTarget", () => {
	const pick = (
		children: DashboardSidebarProjectChild[],
		gone: string[] = [],
	) => pickNumberTarget(project("p", children), (id) => !gone.includes(id));

	test("opens the first session in Quick, though others are above it", () => {
		const children = [
			folder("🧭 workstreams", ["w"]),
			folder("📌 pinned", ["p1"]),
			folder("✋ quick", ["q1", "q2"], true),
			folder("🔥 grill", ["g"]),
		];
		expect(pick(children)).toEqual({
			projectId: "p",
			folderId: "✋ quick",
			workspaceId: "q1",
		});
		expect(pick(children, ["q1"])?.workspaceId).toBe("q2");
	});

	test("goes on to the next folder down, and Pinned after them", () => {
		const children = [
			folder("📌 pinned", ["p1"]),
			folder("✋ quick", []),
			folder("👀 review", ["v"]),
			folder("🏃 running", ["r"]),
		];
		expect(pick(children)?.workspaceId).toBe("v");
		expect(pick(children, ["v", "r"])?.workspaceId).toBe("p1");
	});

	test("leaves Pinned for last behind the user's own folders too", () => {
		const children = [folder("📌 pinned", ["p1"]), folder("Ideas", ["i"])];
		expect(pick(children)?.workspaceId).toBe("i");
		expect(pick(children, ["i"])?.workspaceId).toBe("p1");
	});

	test("opens the first row of a project with no stage folders", () => {
		expect(pick([row("a"), folder("Ideas", ["b"])])).toEqual({
			projectId: "p",
			folderId: null,
			workspaceId: "a",
		});
		expect(pick([])).toBeNull();
	});
});
