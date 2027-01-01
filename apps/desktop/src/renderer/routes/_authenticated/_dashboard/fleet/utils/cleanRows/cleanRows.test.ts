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
	limitStages,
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

describe("rows on a gone Mac", () => {
	const gone = new Set(["q1", "run1", "loose1"]);
	const [found] = cleanProjects(
		[
			project(
				"memo",
				{
					"✋ quick": ["q1", "q2"],
					"👀 review": ["r1"],
					"🏃 running": ["run1", "run2"],
				},
				["loose1", "loose2"],
			),
		],
		[],
		gone,
	);
	if (!found) throw new Error("No project");
	const lists = (opened: string[] = []) =>
		limitStages(
			found.project,
			(stage) => stage === "quick" || stage === "review",
			(id) => opened.includes(id),
			null,
		);

	test("go under every stage, in the order of their own", () => {
		expect([...cleanRowIds(lists())]).toEqual([
			"q2",
			"r1",
			"run2",
			"loose2",
			"q1",
			"run1",
			"loose1",
		]);
		expect(new Set(lists().map(({ id }) => id)).size).toBe(lists().length);
	});

	test("keep the stage they count in", () => {
		const stageOf = new Map(
			found.filed.map(({ name, stage }) => [name, stage]),
		);
		expect([...gone].map((id) => stageOf.get(id))).toEqual([
			"quick",
			"running",
			null,
		]);
	});

	test("the first ten go to the ones the user can open, with the line right under them", () => {
		const quick = Array.from({ length: 12 }, (_, at) => `q${at}`);
		const [full] = cleanProjects(
			[project("full", { "✋ quick": quick, "🏃 running": ["run"] })],
			[],
			new Set(["q0", "q1"]),
		);
		if (!full) throw new Error("No project");
		const shown = limitStages(
			full.project,
			(stage) => stage === "quick",
			() => false,
			null,
		);
		expect(shown.map(({ rows, more }) => [rows.length, more?.label])).toEqual([
			[10, "Show 2 more"],
			[1, undefined],
			[0, undefined],
		]);
	});

	test("a stage the user opened keeps one ten for both", () => {
		const running = Array.from({ length: 12 }, (_, at) => `r${at}`);
		const [full] = cleanProjects(
			[project("full", { "🏃 running": running })],
			[],
			new Set(running.slice(0, 6)),
		);
		if (!full) throw new Error("No project");
		const shown = (opened: string[]) =>
			limitStages(
				full.project,
				() => false,
				(id) => opened.includes(id),
				null,
			);
		const folded = shown([]);
		expect(folded.map(({ rows, more }) => [rows.length, more?.label])).toEqual([
			[6, undefined],
			[4, "Show 2 more"],
		]);
		const opened = shown(folded.flatMap(({ more }) => more?.id ?? []));
		expect(opened.map(({ rows, more }) => [rows.length, more?.label])).toEqual([
			[6, undefined],
			[6, "Show less"],
		]);
	});
});

describe("limitStages", () => {
	const quick = Array.from({ length: 8 }, (_, at) => `q${at}`);
	const review = Array.from({ length: 4 }, (_, at) => `r${at}`);
	const running = Array.from({ length: 12 }, (_, at) => `run${at}`);
	const [found] = cleanProjects(
		[
			project("memo", {
				"✋ quick": quick,
				"👀 review": review,
				"🏃 running": running,
			}),
		],
		[],
	);
	if (!found) throw new Error("No project");
	const lists = (openId: string | null = null, opened: string[] = []) =>
		limitStages(
			found.project,
			(stage) => stage !== "running",
			(id) => opened.includes(id),
			openId,
		);
	const onScreen = (...args: Parameters<typeof lists>) => [
		...cleanRowIds(lists(...args)),
	];
	const labels = (...args: Parameters<typeof lists>) =>
		lists(...args).map(({ more }) => more?.label ?? null);
	const ownTen = running.slice(0, 10);

	test("the stages every project shows share one first ten, and one the user opened has its own", () => {
		expect(onScreen()).toEqual([...quick, "r0", "r1", ...ownTen]);
		expect(labels()).toEqual([null, "Show 2 more", "Show 2 more"]);
	});

	test("the open session's row shows past the ten", () => {
		expect(onScreen("r3")).toEqual([...quick, "r0", "r1", "r3", ...ownTen]);
		expect(labels("r3")).toEqual([null, "Show 1 more", "Show 2 more"]);
	});

	test("opened up, the shared ones all show and the other stage stays folded", () => {
		const opened = lists()
			.flatMap(({ more }) => more?.id ?? [])
			.slice(0, 1);
		expect(onScreen(null, opened)).toEqual([...quick, ...review, ...ownTen]);
		expect(labels(null, opened)).toEqual([null, "Show less", "Show 2 more"]);
	});
});

test("the line under a list says how many it leaves out", () => {
	const rows = Array.from({ length: 13 }, (_, at) => ({ id: `${at}` }));
	const label = (isOpened: boolean, openId: string | null) =>
		showMoreLabel(13, limitRows(rows, isOpened, openId).length);
	expect(label(false, null)).toBe("Show 3 more");
	expect(label(false, "12")).toBe("Show 2 more");
	expect(label(true, null)).toBe("Show less");
	expect(showMoreLabel(10, 10)).toBeNull();
	// The open session is the 11th, so folding the list hides nothing.
	expect(showMoreLabel(11, 11, 11)).toBeNull();
});
