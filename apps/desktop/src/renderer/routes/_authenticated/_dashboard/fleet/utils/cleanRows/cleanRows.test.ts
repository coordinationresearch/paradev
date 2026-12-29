import { describe, expect, test } from "bun:test";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { getProjectChildrenWorkspaces } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/projectChildren";
import {
	makeProject,
	makeSection,
	makeWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/testProjectFixtures";
import {
	CLEAN_SESSIONS_ID,
	cleanGroups,
	cleanRowIds,
	cleanWaiting,
	limitRows,
	nextRows,
	showMoreLabel,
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

describe("cleanGroups", () => {
	test("keeps what waits on the user, by stage, and drops a project with nothing", () => {
		const groups = cleanGroups(
			[
				project("memo", {
					"🏃 running": ["run"],
					"👀 review": ["look"],
					"🔍 peek": ["peek"],
					"✋ quick": ["b", "a"],
					"✅ done": ["done"],
				}),
				project("quiet", { "🏃 running": ["other"] }),
			],
			[],
			null,
		);
		expect(drawn(groups)).toEqual([
			[
				"memo",
				[
					["✋ quick", ["b", "a"]],
					["👀 review", ["look"]],
				],
			],
		]);
		expect(groups[0]).toMatchObject({ isCollapsed: false, groupId: null });
	});

	test("leaves a marked session to Priority, even the open one", () => {
		const projects = [
			project("memo", { "✋ quick": ["⭐ ✋ ⚖️ Legal", "🚨 🖥️ Mac"] }),
		];
		expect(cleanGroups(projects, [], "⭐ ✋ ⚖️ Legal")).toEqual([]);
	});

	test("keeps the open session whatever its stage", () => {
		const projects = [
			project("memo", { "🏃 running": ["run", "other"] }, ["main"]),
		];
		expect(drawn(cleanGroups(projects, [], "run"))).toEqual([
			["memo", [["🏃 running", ["run"]]]],
		]);
		expect(drawn(cleanGroups(projects, [], "main"))).toEqual([
			["memo", ["main"]],
		]);
	});

	test("goes by the name of a session in Pinned, in no folder or in the Pinned lane", () => {
		const pinned = [
			makeWorkspace({ id: "lane", name: "🔥 🛣️ lane", projectId: "memo" }),
			makeWorkspace({ id: "solo", name: "👀 🎻 solo", projectId: null }),
		];
		expect(
			drawn(
				cleanGroups(
					[
						project("memo", { "📌 pinned": ["✋ 📎 kept", "plain"] }, [
							"✋ 🪢 loose",
						]),
						project(CLEAN_SESSIONS_ID, {}),
					],
					pinned,
					null,
				),
			),
		).toEqual([
			[
				"memo",
				[
					["✋ quick", ["✋ 🪢 loose", "✋ 📎 kept"]],
					["🔥 grill", ["lane"]],
				],
			],
			[CLEAN_SESSIONS_ID, [["👀 review", ["solo"]]]],
		]);
	});
});

test("cleanWaiting leaves out the open session while it runs", () => {
	const groups = cleanGroups(
		[project("memo", { "✋ quick": ["a", "b"], "🏃 running": ["run"] })],
		[],
		"run",
	);
	expect(groups.map(cleanWaiting)).toEqual([2]);
});

describe("cleanRowIds", () => {
	const many = Array.from({ length: 12 }, (_, at) => `q${at}`);
	const groups = cleanGroups(
		[project("memo", { "✋ quick": many, "👀 review": ["look"] })],
		[],
		"q11",
	);
	const ids = (options: Partial<Parameters<typeof cleanRowIds>[1]> = {}) => [
		...cleanRowIds(groups, {
			isFlat: false,
			openId: "q11",
			isWhole: () => false,
			isFolded: () => false,
			...options,
		}),
	];

	test("has each folder's first ten and the open session past them", () => {
		expect(ids()).toEqual([...many.slice(0, 10), "q11", "look"]);
		expect(ids({ isWhole: (id) => id === "memo:quick" })).toHaveLength(13);
		expect(ids({ isFolded: (stage) => stage === "quick" })).toEqual(["look"]);
	});

	test("has a project's first ten when it lists no folders", () => {
		expect(ids({ isFlat: true })).toEqual([...many.slice(0, 10), "q11"]);
		expect(ids({ isFlat: true, isWhole: (id) => id === "memo" })).toHaveLength(
			getProjectChildrenWorkspaces(groups[0]?.children ?? []).length,
		);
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
});

test("nextRows has what waits and the open session, unless Priority has it", () => {
	const named = (id: string, name = id) => ({
		...makeWorkspace({ id, name }),
		projectName: null,
		projectIconUrl: null,
	});
	const queued = [named("asks"), named("runs")];
	const all = [...queued, named("bare"), named("marked", "⭐ 📍 marked")];
	const ids = (openId: string | null) =>
		nextRows(queued, new Set(["asks"]), all, openId).map(({ id }) => id);
	expect(ids(null)).toEqual(["asks"]);
	expect(ids("runs")).toEqual(["asks", "runs"]);
	expect(ids("bare")).toEqual(["asks", "bare"]);
	expect(ids("marked")).toEqual(["asks"]);
});
