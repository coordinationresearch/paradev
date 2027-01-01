import { describe, expect, test } from "bun:test";
import {
	makeProject,
	makeSection,
	makeWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/testProjectFixtures";
import { SIDEBAR_LANES } from "renderer/stores/sidebar-lane-order";
import { foldPriority, foldRunning, priorityRows } from "./priorityRows";

const row = (name: string) => makeWorkspace({ id: name, name });
const project = (name: string, loose: string[], filed: string[] = []) =>
	makeProject({
		id: name,
		name,
		iconUrl: `${name}.png`,
		children: [
			...loose.map((rowName) => ({
				type: "workspace" as const,
				workspace: row(rowName),
			})),
			{
				type: "section" as const,
				section: makeSection({
					id: `${name}-folder`,
					name: "📌 pinned",
					isCollapsed: true,
					workspaces: filed.map(row),
				}),
			},
		],
	});
const names = (rows: { name: string }[]) => rows.map(({ name }) => name);

describe("foldRunning", () => {
	const rows = [
		{ id: "asks", stage: "quick" as const },
		{ id: "runs", stage: "running" as const },
		{ id: "sleeps", stage: "scheduled" as const },
		{ id: "peek", stage: "peek" as const },
		{ id: "none", stage: null },
	];
	const ids = (kept: { id: string }[]) => kept.map(({ id }) => id);

	test("leaves out the running and scheduled rows", () => {
		expect(ids(foldRunning(rows))).toEqual(["asks", "peek", "none"]);
	});

	test("keeps a running row that is already on screen", () => {
		expect(ids(foldRunning(rows, [{ id: "runs" }]))).toEqual([
			"asks",
			"runs",
			"peek",
			"none",
		]);
	});

	test("keeps the open session's row while it runs", () => {
		expect(ids(foldRunning(rows, [], "runs"))).toEqual([
			"asks",
			"runs",
			"peek",
			"none",
		]);
	});
});

describe("foldPriority", () => {
	const quick = Array.from({ length: 12 }, (_, at) => ({
		id: `q${at}`,
		stage: "quick" as const,
	}));
	const rows = [{ id: "runs", stage: "running" as const }, ...quick];
	const first = (count: number) => quick.slice(0, count).map(({ id }) => id);
	const ids = (kept: { id: string }[]) => kept.map(({ id }) => id);

	test("shows the first ten, counting the running ones only where they show", () => {
		expect(ids(foldPriority(rows, false))).toEqual(["runs", ...first(9)]);
		expect(ids(foldPriority(rows, true))).toEqual(first(10));
	});

	test("a stage the user opened has its own ten", () => {
		const last = [...quick, { id: "runs", stage: "running" as const }];
		expect(ids(foldPriority(last, false, [], undefined, ["running"]))).toEqual([
			...first(10),
			"runs",
		]);
	});

	test("keeps the open session's row and the ones already on screen", () => {
		expect(ids(foldPriority(rows, true, [{ id: "q10" }], "q11"))).toEqual(
			first(12),
		);
	});
});

describe("priorityRows", () => {
	test("puts urgent before high, each by stage", () => {
		const rows = priorityRows(
			[],
			[
				project("Memo", ["⭐ 🔍 🤝 Pairs", "🔍 🐦 Plain"], ["🚨 ✋ 🎄 Cards"]),
				project("Brain", ["🚨 ✋ 🤑 Investors"], ["⭐ ✋ 🛡️ Code"]),
			],
			[],
			SIDEBAR_LANES,
		);
		expect(names(rows)).toEqual([
			"🚨 ✋ 🎄 Cards",
			"🚨 ✋ 🤑 Investors",
			"⭐ ✋ 🛡️ Code",
			"⭐ 🔍 🤝 Pairs",
		]);
	});

	test("follows the folders' order, a row with no stage last", () => {
		const rows = priorityRows(
			[],
			[
				project("Memo", [
					"⭐ 🐦 None",
					"⭐ 💤 🐦 Later",
					"⭐ 🏃 🐦 Running",
					"⭐ ✅ 🐦 Done",
					"⭐ 👀 🐦 Review",
					"⭐ 🔍 🐦 Peek",
					"⭐ 🔥 🐦 Grill",
					"⭐ ✋ 🐦 Quick",
				]),
			],
			[],
			SIDEBAR_LANES,
		);
		expect(rows.map((item) => item.stage)).toEqual([
			"quick",
			"grill",
			"peek",
			"review",
			"done",
			"running",
			"later",
			null,
		]);
	});

	test("sorts a stage as its folder does, across projects", () => {
		const rows = priorityRows(
			[],
			[
				project("Memo", ["⭐ ✋ 🐦 Old ⏳ 12h", "⭐ 🏃 🐦 Slow 🟢 40m"]),
				project("Brain", ["⭐ ✋ 🐦 New ⏳ 1m", "⭐ 🏃 🐦 Soon 🟢 5m"]),
			],
			[],
			SIDEBAR_LANES,
		);
		expect(names(rows)).toEqual([
			"⭐ ✋ 🐦 New ⏳ 1m",
			"⭐ ✋ 🐦 Old ⏳ 12h",
			"⭐ 🏃 🐦 Soon 🟢 5m",
			"⭐ 🏃 🐦 Slow 🟢 40m",
		]);
	});

	test("takes the stage from the row's folder when its name has none", () => {
		const memo = makeProject({
			id: "Memo",
			name: "Memo",
			children: [
				{
					type: "section",
					section: makeSection({
						id: "quick",
						name: "✋ quick",
						workspaces: [row("⭐ 🐦 A")],
					}),
				},
			],
		});
		expect(priorityRows([], [memo], [], SIDEBAR_LANES)[0]?.stage).toBe("quick");
	});

	test("keeps the folder's stage when the Pinned lane lists the row first", () => {
		const memo = makeProject({
			id: "Memo",
			name: "Memo",
			children: [
				{
					type: "section",
					section: makeSection({
						id: "quick",
						name: "✋ quick",
						workspaces: [row("⭐ 🐦 A")],
					}),
				},
			],
		});
		const pinned = {
			...row("⭐ 🐦 A"),
			projectName: "Memo",
			projectIconUrl: null,
		};
		for (const lanes of [
			["pinned", "workspaces", "sessions"],
			["workspaces", "pinned", "sessions"],
		] as const)
			expect(priorityRows([pinned], [memo], [], lanes)[0]?.stage).toBe("quick");
		expect(
			priorityRows([pinned], [], [], SIDEBAR_LANES, [memo])[0]?.stage,
		).toBe("quick");
	});

	test("reads a mark typed after the stage icon", () => {
		const rows = priorityRows(
			[],
			[project("Memo", ["👀 🚨 📝 Draft"])],
			[],
			SIDEBAR_LANES,
		);
		expect(names(rows)).toEqual(["👀 🚨 📝 Draft"]);
	});

	test("names each row's project, and none for a session without one", () => {
		const rows = priorityRows(
			[],
			[project("Memo", ["⭐ 🐦 A"])],
			[row("⭐ 🐦 B")],
			SIDEBAR_LANES,
		);
		expect(rows.map((item) => [item.projectName, item.projectIconUrl])).toEqual(
			[
				["Memo", "Memo.png"],
				[null, null],
			],
		);
	});

	test("follows the lanes when the user moves one", () => {
		const rows = priorityRows(
			[],
			[project("Memo", ["⭐ 🐦 A"])],
			[row("⭐ 🐦 B")],
			["sessions", "pinned", "workspaces"],
		);
		expect(names(rows)).toEqual(["⭐ 🐦 B", "⭐ 🐦 A"]);
	});

	test("puts a gone Mac's sessions last, whatever their mark", () => {
		const lost = (name: string) => ({
			...row(name),
			hostId: "gone",
			hostIsOnline: false,
		});
		const rows = priorityRows(
			[],
			[],
			[
				lost("⭐ ✋ 🐦 A"),
				lost("🚨 ✋ 🐦 B"),
				row("🚨 🏃 🐦 C"),
				row("⭐ 🏃 🐦 D"),
			],
			SIDEBAR_LANES,
			undefined,
			undefined,
			new Set(["gone"]),
		);
		expect(names(rows)).toEqual([
			"🚨 🏃 🐦 C",
			"⭐ 🏃 🐦 D",
			"🚨 ✋ 🐦 B",
			"⭐ ✋ 🐦 A",
		]);
	});

	test("lists a session in two lanes once", () => {
		const pinned = {
			...row("🚨 🐦 A"),
			projectName: "Memo",
			projectIconUrl: null,
		};
		expect(
			priorityRows([pinned], [project("Memo", ["🚨 🐦 A"])], [], SIDEBAR_LANES),
		).toHaveLength(1);
	});
});
