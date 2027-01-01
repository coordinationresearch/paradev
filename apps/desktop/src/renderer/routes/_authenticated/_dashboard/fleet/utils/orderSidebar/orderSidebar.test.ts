import { describe, expect, test } from "bun:test";
import type { DashboardSidebarProjectChild } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import {
	makeProject,
	makeSection,
	makeWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/testProjectFixtures";
import {
	countdownMinutes,
	finishMinutes,
	fleetWorkspaceIds,
	folderStage,
	followShownOrder,
	orderFleetSidebar,
} from "./orderSidebar";

/** 2:00 PM local, so "done ~3:30" is 90 minutes off. */
const NOW = new Date(2026, 11, 18, 14, 0).getTime();

const row = (name: string): DashboardSidebarProjectChild => ({
	type: "workspace",
	workspace: makeWorkspace({ id: name, name }),
});
const folder = (
	name: string,
	rows: string[] = [],
): DashboardSidebarProjectChild => ({
	type: "section",
	section: makeSection({
		id: name,
		name,
		workspaces: rows.map((rowName) =>
			makeWorkspace({ id: rowName, name: rowName }),
		),
	}),
});
const project = (children: DashboardSidebarProjectChild[]) =>
	makeProject({ id: "p", name: "Fleet", children });

/** The order shown: a folder as its name, a loose row as "· name". */
function shown(children: DashboardSidebarProjectChild[]): string[] {
	return children.map((child) =>
		child.type === "section" ? child.section.name : `· ${child.workspace.name}`,
	);
}
function rowsOf(children: DashboardSidebarProjectChild[], name: string) {
	const child = children.find(
		(entry) => entry.type === "section" && entry.section.name === name,
	);
	return child?.type === "section"
		? child.section.workspaces.map((workspace) => workspace.name)
		: [];
}
const order = (children: DashboardSidebarProjectChild[]) =>
	orderFleetSidebar([project(children)], NOW)[0]?.children ?? [];

describe("folderStage", () => {
	test.each([
		["✋ quick", "quick"],
		["🔥 grill", "grill"],
		["👀 review", "review"],
		["🔍 peek", "peek"],
		["✅ done", "done"],
		["🏃 running", "running"],
		["⚙️ running", "running"],
		["💤 later", "later"],
		["💤 parked", "later"],
		["🕒 scheduled", "scheduled"],
		["📌 pinned", "pinned"],
		["⏸ standby", "scheduled"],
		["⏸️ Standby", "scheduled"],
		["✋ Quick", "quick"],
	])("%s is %s", (name, stage) => {
		expect(folderStage(name)).toBe(stage as never);
	});

	test.each([
		["⏸ paused"],
		["🕒 ideas"],
		["automation"],
		["new group"],
		["🧪 experiments"],
	])("%s is the user's own", (name) => {
		expect(folderStage(name)).toBeNull();
	});
});

describe("orderFleetSidebar", () => {
	test("stage folders take one order, in the places folders hold", () => {
		const children = order([
			folder("👀 review"),
			folder("📌 pinned"),
			row("🧾 Loose"),
			folder("🔍 peek"),
			folder("🏃 running"),
			folder("🔥 grill"),
			folder("⏸ standby"),
			folder("✋ quick"),
			folder("💤 parked"),
			folder("🕒 scheduled"),
			folder("✅ done"),
		]);
		expect(shown(children)).toEqual([
			"📌 pinned",
			"✋ quick",
			"· 🧾 Loose",
			"🔥 grill",
			"🔍 peek",
			"👀 review",
			"✅ done",
			"🏃 running",
			"⏸ standby",
			"🕒 scheduled",
			"💤 parked",
		]);
	});

	test("a gone Mac's sessions go last in a stage folder, and keep their place in Pinned and the user's own", () => {
		const names = ["🏃 🅰️ A 🟢 1m", "🏃 🅱️ B 🟢 2m", "🏃 🆎 C 🟢 3m"];
		const filed = (name: string): DashboardSidebarProjectChild => ({
			type: "section",
			section: makeSection({
				id: name,
				name,
				workspaces: names.map((rowName, at) =>
					makeWorkspace({
						id: `${name} ${rowName}`,
						name: rowName,
						hostId: at === 0 ? "gone" : "here",
						hostIsOnline: at !== 0,
					}),
				),
			}),
		});
		const folders = ["🏃 running", "📌 pinned", "🧪 experiments"];
		const children =
			orderFleetSidebar(
				[project(folders.map(filed))],
				NOW,
				new Set(["gone"]),
			)[0]?.children ?? [];
		const [a, b, c] = names;
		expect(folders.map((name) => rowsOf(children, name))).toEqual([
			[b, c, a],
			[a, b, c],
			[a, b, c],
		] as string[][]);
	});

	test("ordering a folder with a gone Mac's session again gives the same objects", () => {
		const running = ["🏃 🅰️ A 🟢 1m", "🏃 🅱️ B 🟢 2m"].map((name, at) =>
			makeWorkspace({
				id: name,
				name,
				hostId: at === 0 ? "gone" : "here",
				hostIsOnline: at !== 0,
			}),
		);
		const section = makeSection({
			id: "running",
			name: "🏃 running",
			workspaces: running,
		});
		const gone = new Set(["gone"]);
		const once = orderFleetSidebar(
			[project([{ type: "section", section }])],
			NOW,
			gone,
		);
		expect(orderFleetSidebar(once, NOW, gone)).toBe(once);
	});

	test("Scheduled goes by the soonest to wake, and a row with no time is last", () => {
		const [asleep] = order([
			folder("🕒 scheduled", [
				"🎼 Concert",
				"📚 Course 🟢 2d",
				"✉️ Letter 🟢 18h",
				"🧪 Trial 🔴 8m late",
			]),
		]);
		expect(
			asleep?.type === "section" &&
				asleep.section.workspaces.map(({ name }) => name),
		).toEqual([
			"🧪 Trial 🔴 8m late",
			"✉️ Letter 🟢 18h",
			"📚 Course 🟢 2d",
			"🎼 Concert",
		]);
	});

	test("the user's own folders follow the stage folders, in drag order", () => {
		const children = order([
			folder("🧪 experiments"),
			folder("automation"),
			folder("🏃 running"),
			folder("new group"),
			folder("✋ quick"),
		]);
		expect(shown(children)).toEqual([
			"✋ quick",
			"🏃 running",
			"🧪 experiments",
			"automation",
			"new group",
		]);
	});

	test("Workstreams goes above Pinned", () => {
		const children = order([
			folder("✋ quick"),
			folder("🧪 experiments"),
			folder("📌 pinned"),
			folder("🧭 workstreams"),
		]);
		expect(shown(children)).toEqual([
			"🧭 workstreams",
			"📌 pinned",
			"✋ quick",
			"🧪 experiments",
		]);
	});

	test("workstreams keep one order whatever their stage, mark or wait", () => {
		const children = order([
			folder("🧭 workstreams", [
				"🚨 ✋ ⚖️ Legal ⏳ 12h",
				"🧾 Not a workstream",
				"✋ 🏦 Company setup ⏳ 1d",
				"🏃 👥 Team 🟢 40m",
				"🚨 ✋ 🤑 Investors ⏳ 1.5h",
				"🎯 Targets",
				"🔥 📣 Go to market ⏳ 12h",
			]),
		]);
		expect(rowsOf(children, "🧭 workstreams")).toEqual([
			"🎯 Targets",
			"🔥 📣 Go to market ⏳ 12h",
			"🚨 ✋ 🤑 Investors ⏳ 1.5h",
			"🏃 👥 Team 🟢 40m",
			"🚨 ✋ ⚖️ Legal ⏳ 12h",
			"✋ 🏦 Company setup ⏳ 1d",
			"🧾 Not a workstream",
		]);
		expect(order(children)).toEqual(children);
	});

	test("loose rows keep their places", () => {
		const children = order([
			row("🅰️ First"),
			folder("🏃 running"),
			row("🅱️ Between"),
			folder("✋ quick"),
			row("🆎 Last"),
		]);
		expect(shown(children)).toEqual([
			"· 🅰️ First",
			"✋ quick",
			"· 🅱️ Between",
			"🏃 running",
			"· 🆎 Last",
		]);
	});

	test("in an ask folder, marked rows go first, then the newest", () => {
		const ask = (name: string, lastActivityAt: number | null = null) =>
			makeWorkspace({ id: name, name, lastActivityAt });
		const children = order([
			{
				type: "section",
				section: makeSection({
					id: "quick",
					name: "✋ quick",
					workspaces: [
						ask("❓ Old ⏳ 1.5h"),
						ask("❓ New ⏳ 5m"),
						ask("⭐ ❓ Starred ⏳ 2h"),
						ask("🚨 ❓ Urgent ⏳ 3h"),
						ask("❓ Mid ⏳ 40m"),
						ask("❓ Just asked", NOW - 20_000),
					],
				}),
			},
		]);
		expect(rowsOf(children, "✋ quick")).toEqual([
			"🚨 ❓ Urgent ⏳ 3h",
			"⭐ ❓ Starred ⏳ 2h",
			"❓ Just asked",
			"❓ New ⏳ 5m",
			"❓ Mid ⏳ 40m",
			"❓ Old ⏳ 1.5h",
		]);
	});

	test("ties keep drag order, and grill and review sort too", () => {
		const children = order([
			folder("🔥 grill", ["🧠 C ⏳ 4h", "🧠 B ⏳ 3h", "🧠 A ⏳ 3h"]),
			folder("👀 review", ["📄 Y ⏳ 2h", "📄 X ⏳ 1h"]),
		]);
		expect(rowsOf(children, "🔥 grill")).toEqual([
			"🧠 B ⏳ 3h",
			"🧠 A ⏳ 3h",
			"🧠 C ⏳ 4h",
		]);
		expect(rowsOf(children, "👀 review")).toEqual(["📄 X ⏳ 1h", "📄 Y ⏳ 2h"]);
	});

	test("Peek: marked rows first, then the soonest countdown, untimed last", () => {
		const children = order([
			folder("🔍 peek", [
				"🔨 Later 🟢 1h15m",
				"🔨 Untimed ⏳ 20m",
				"🔨 Soon 🟠 3m",
				"⭐ 🔨 Starred 🟢 2h",
				"🔨 Late 🔴 8m late",
				"🔨 Now 🟠 due now",
				"🔨 Mid 🟢 40m · done ~3:30",
			]),
		]);
		expect(rowsOf(children, "🔍 peek")).toEqual([
			"⭐ 🔨 Starred 🟢 2h",
			"🔨 Late 🔴 8m late",
			"🔨 Now 🟠 due now",
			"🔨 Soon 🟠 3m",
			"🔨 Mid 🟢 40m · done ~3:30",
			"🔨 Later 🟢 1h15m",
			"🔨 Untimed ⏳ 20m",
		]);
	});

	test("Running: the soonest done time, then the rest by countdown", () => {
		const children = order([
			folder("🏃 running", [
				"🔨 No finish 🟢 10m",
				"🔨 Untimed",
				"🔨 Finish late 🟢 5m · done ~4:15",
				"🔨 Finish soon 🟢 50m · done ~2:45",
				"🔨 Overdue 🔴 1.5h late",
				"🔨 Limit ⚠️ limit",
				"🔨 Finish passed 🔴 2h late · done ~1:30",
			]),
		]);
		expect(rowsOf(children, "🏃 running")).toEqual([
			"🔨 Finish passed 🔴 2h late · done ~1:30",
			"🔨 Finish soon 🟢 50m · done ~2:45",
			"🔨 Finish late 🟢 5m · done ~4:15",
			"🔨 Overdue 🔴 1.5h late",
			"🔨 No finish 🟢 10m",
			"🔨 Untimed",
			"🔨 Limit ⚠️ limit",
		]);
	});

	test("Done: the newest first, by its wait, else the agent's last event", () => {
		const hour = 3_600_000;
		const done = (name: string, lastActivityAt: number | null = null) =>
			makeWorkspace({ id: name, name, lastActivityAt });
		const children = order([
			{
				type: "section",
				section: makeSection({
					id: "done",
					name: "✅ done",
					workspaces: [
						done("📦 Old ⏳ 2d"),
						done("📦 Fresh ⏳ 1m"),
						done("📦 Untagged", NOW - 3 * hour),
						done("📦 Hours ⏳ 6h"),
					],
				}),
			},
		]);
		expect(rowsOf(children, "✅ done")).toEqual([
			"📦 Fresh ⏳ 1m",
			"📦 Untagged",
			"📦 Hours ⏳ 6h",
			"📦 Old ⏳ 2d",
		]);
	});

	test("rows in Pinned, Later and the user's own folders keep drag order", () => {
		const names = ["🔨 B 🟢 5m", "🚨 🔨 A 🔴 8h late", "🔨 C ⏳ 9h"];
		for (const name of ["📌 pinned", "💤 later", "automation"]) {
			expect(rowsOf(order([folder(name, names)]), name)).toEqual(names);
		}
	});

	test("the same objects come back when nothing moves", () => {
		const projects = [
			project([
				folder("📌 pinned", ["🚢 A"]),
				folder("✋ quick", ["❓ New ⏳ 5m", "❓ Old ⏳ 2h"]),
				row("🧾 Loose"),
				folder("🏃 running", ["🔨 B", "🔨 A"]),
			]),
			makeProject({ id: "empty", name: "Empty" }),
		];
		expect(orderFleetSidebar(projects, NOW)).toBe(projects);
	});

	test("an unmoved project and folder keep their identity beside a moved one", () => {
		const still = project([folder("✋ quick"), folder("🏃 running")]);
		const moved = makeProject({
			id: "q",
			name: "Other",
			children: [folder("🏃 running"), folder("✋ quick", ["❓ B", "🚨 ❓ A"])],
		});
		const result = orderFleetSidebar([still, moved], NOW);
		expect(result[0]).toBe(still);
		expect(result[1]).not.toBe(moved);
		expect(result[1]?.children[1]).toBe(moved.children[0]);
	});

	test("ordering the output again gives itself", () => {
		const once = orderFleetSidebar(
			[
				project([
					folder("🏃 running", ["🔨 A 🟢 5m", "🔨 B 🟢 1m · done ~2:30"]),
					folder("🔍 peek", ["🔨 C 🟢 9m", "🔨 D 🔴 2m late"]),
					row("🧾 Loose"),
					folder("👀 review", ["📄 New ⏳ 1m", "⭐ 📄 Marked", "📄 Old ⏳ 2h"]),
					folder("new group"),
					folder("📌 pinned"),
				]),
			],
			NOW,
		);
		expect(orderFleetSidebar(once, NOW)).toBe(once);
	});
});

describe("the hook's times", () => {
	test.each([
		["🟢 12m", 12],
		["🟢 1h15m", 75],
		["🟠 3m", 3],
		["🟠 due now", 0],
		["🔴 8m late", -8],
		["🔴 1.5h late", -90],
		["🔴 2d late", -2880],
		["🟢 40m · done ~3:30", 40],
		["2:10", 10],
		["⏳ 40m", null],
		["⚠️ limit", null],
		["", null],
	])("%s counts down %p minutes", (tag, minutes) => {
		expect(countdownMinutes(tag, NOW)).toBe(minutes as never);
	});

	test.each([
		["🟢 40m · done ~3:30", 90],
		["🔴 2h late · done ~1:30", -30],
		["🟢 5m · done ~10:00", 480 - 720],
		["🟢 5m · done ~9:59", 479],
		["🟢 40m", null],
	])("%s finishes in %p minutes", (tag, minutes) => {
		expect(finishMinutes(tag, NOW)).toBe(minutes as never);
	});
});

describe("closing a session lands next to it on screen", () => {
	test("the shown ids follow the sidebar, folders and loose rows alike", () => {
		const shown = orderFleetSidebar(
			[
				project([
					folder("🏃 running", ["A"]),
					row("Loose"),
					folder("✋ quick", ["Old ⏳ 2h", "New ⏳ 1m"]),
				]),
			],
			NOW,
		);
		expect(fleetWorkspaceIds(shown)).toEqual([
			"New ⏳ 1m",
			"Old ⏳ 2h",
			"Loose",
			"A",
		]);
	});

	test("the drag order's ids take the shown order, others keep their place", () => {
		expect(followShownOrder(["a", "cloud", "b", "c"], ["c", "a", "b"])).toEqual(
			["c", "cloud", "a", "b"],
		);
		expect(followShownOrder(["a", "b"], null)).toEqual(["a", "b"]);
	});
});
