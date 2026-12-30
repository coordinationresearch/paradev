import { describe, expect, test } from "bun:test";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import {
	makeProject,
	makeSection,
	makeWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/testProjectFixtures";
import {
	CLEAN_SESSIONS_ID,
	cleanProjects,
	cleanRowIds,
	limitRows,
	nextRows,
	showMoreLabel,
	shownRows,
} from "./cleanRows";

const row = (name: string) => makeWorkspace({ id: name, name });
const project = (
	id: string,
	folders: Record<string, string[]>,
	loose: string[] = [],
) =>
	makeProject({
		id,
		name: id,
		isCollapsed: true,
		groupId: "a-section",
		children: [
			...loose.map((name) => ({
				type: "workspace" as const,
				workspace: row(name),
			})),
			...Object.entries(folders).map(([name, rows]) => ({
				type: "section" as const,
				section: makeSection({
					id: `${id}-${name}`,
					name,
					isCollapsed: true,
					workspaces: rows.map(row),
				}),
			})),
		],
	});
const drawn = (projects: DashboardSidebarProject[]) =>
	projects.map(({ id, children }) => [
		id,
		children.map((child) =>
			child.type === "section"
				? [child.section.name, child.section.workspaces.map((w) => w.id)]
				: child.workspace.id,
		),
	]);

const pin = (id: string, name: string, projectId: string | null) => ({
	...makeWorkspace({ id, name, projectId }),
	projectName: projectId && `The ${projectId}`,
	projectIconUrl: null,
});

describe("cleanProjects", () => {
	const listed = cleanProjects(
		[
			project(
				"memo",
				{
					"📌 pinned": ["🏃 📎 kept", "✋ 🪢 asks"],
					"🏃 running": ["run", "⭐ 🧭 marked run"],
					"✋ quick": ["b", "🚨 🖥️ marked ask"],
					"✅ done": ["done"],
				},
				["main"],
			),
			project("quiet", { "💤 parked": ["parked"] }),
			project("empty", {}),
			project(CLEAN_SESSIONS_ID, {}),
		],
		[
			pin("lane", "🏃 🛣️ lane", "memo"),
			pin("solo", "🎻 solo", null),
			pin("gone", "✋ 🚪 gone", "unlisted"),
		],
	);

	test("has every session once, by project and stage, but the marked ones Priority has", () => {
		expect(drawn(listed.map(({ project }) => project))).toEqual([
			[
				"memo",
				[
					["✋ quick", ["✋ 🪢 asks", "b"]],
					["✅ done", ["done"]],
					["🏃 running", ["🏃 📎 kept", "run", "⭐ 🧭 marked run", "lane"]],
					"main",
				],
			],
			["quiet", [["💤 parked", ["parked"]]]],
			[CLEAN_SESSIONS_ID, ["solo"]],
			["unlisted", [["✋ quick", ["gone"]]]],
		]);
		expect(listed.at(-1)?.project.name).toBe("The unlisted");
		expect(listed[0]?.project).toMatchObject({
			isCollapsed: false,
			groupId: null,
		});
	});

	test("its header counts the marked ones too", () => {
		expect(
			listed[0]?.filed.filter(({ stage }) => stage === "quick"),
		).toHaveLength(3);
	});

	test("a project with only its own checkout has no sessions", () => {
		const checkout = { ...row("main"), type: "local" as const };
		const only = (workspace: typeof checkout) =>
			cleanProjects(
				[
					makeProject({
						id: "site",
						name: "Site",
						children: [{ type: "workspace", workspace }],
					}),
				],
				[],
			)[0]?.hasSessions;
		expect(only(checkout)).toBe(false);
		expect(only({ ...checkout, name: "🏃 🧭 Site 🟢 5m" })).toBe(true);
	});
});

describe("shownRows", () => {
	const memo = project(
		"memo",
		{
			"✋ quick": ["ask"],
			"🏃 running": ["run", "other", "⭐ 🧭 marked"],
		},
		["main"],
	);
	const shown = (stages: string[], openId: string | null = null) =>
		drawn([shownRows(memo, (stage) => stages.includes(stage), openId)])[0]?.[1];

	test("has the stages the user shows", () => {
		expect(shown(["quick"])).toEqual([["✋ quick", ["ask"]]]);
		expect(shown(["running", "none"])).toEqual([
			"main",
			["🏃 running", ["run", "other", "⭐ 🧭 marked"]],
		]);
	});

	test("keeps the open session whatever its stage, unless Priority has it", () => {
		expect(shown([], "run")).toEqual([["🏃 running", ["run"]]]);
		expect(shown([], "main")).toEqual(["main"]);
		expect(shown([], "⭐ 🧭 marked")).toEqual([]);
	});
});

test("each stage has its own first ten, so one the user opens is never behind another", () => {
	const many = Array.from({ length: 12 }, (_, at) => `q${at}`);
	const groups = cleanProjects(
		[project("memo", { "✋ quick": many, "🏃 running": ["run"] })],
		[],
	).map(({ project }) => project);
	const ids = (openId: string | null, isWhole = false) => [
		...cleanRowIds(groups, openId, (id) => isWhole && id === "memo:quick"),
	];
	expect(ids(null)).toEqual([...many.slice(0, 10), "run"]);
	expect(ids("q11")).toEqual([...many.slice(0, 10), "q11", "run"]);
	expect(ids(null, true)).toEqual([...many, "run"]);
});

test("the line under a list says how many it leaves out", () => {
	const rows = Array.from({ length: 13 }, (_, at) => ({ id: `${at}` }));
	const label = (isOpened: boolean, openId: string | null) =>
		showMoreLabel(13, limitRows(rows, isOpened, openId).length);
	expect(label(false, null)).toBe("Show 3 more");
	expect(label(false, "12")).toBe("Show 2 more");
	expect(label(true, null)).toBe("Show less");
	expect(showMoreLabel(10, 10)).toBeNull();
});

test("nextRows has the stages the user shows and the open session, unless Priority has it", () => {
	const named = (id: string, name = id) => pin(id, name, null);
	const queued = [named("asks"), named("runs")];
	const all = [...queued, named("bare"), named("marked", "⭐ 📍 marked")];
	const ids = (openId: string | null, shown = ["asks"]) =>
		nextRows(queued, all, (id) => shown.includes(id), openId).map(
			({ id }) => id,
		);
	expect(ids(null)).toEqual(["asks"]);
	expect(ids("runs")).toEqual(["asks", "runs"]);
	expect(ids("bare")).toEqual(["asks", "bare"]);
	expect(ids("marked")).toEqual(["asks"]);
	expect(ids(null, ["asks", "runs", "bare", "marked"])).toEqual([
		"asks",
		"runs",
		"bare",
	]);
});
