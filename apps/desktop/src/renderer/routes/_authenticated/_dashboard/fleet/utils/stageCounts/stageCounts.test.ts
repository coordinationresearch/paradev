import { describe, expect, test } from "bun:test";
import type { DashboardSidebarProjectChild } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import {
	makeSection,
	makeWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/testProjectFixtures";
import { FOLDER_ORDER } from "../orderSidebar";
import {
	COUNTED_STAGES,
	describeStageCounts,
	rowStageCounts,
	stageCounts,
	stageCountsRecord,
	stageFolder,
	workspaceStage,
} from "./stageCounts";

const row = (name: string): DashboardSidebarProjectChild => ({
	type: "workspace",
	workspace: makeWorkspace({ id: name, name }),
});
const folder = (
	name: string,
	rows: string[],
	isCollapsed = false,
): DashboardSidebarProjectChild => ({
	type: "section",
	section: makeSection({
		id: name,
		name,
		isCollapsed,
		workspaces: rows.map((rowName) =>
			makeWorkspace({ id: `${name}/${rowName}`, name: rowName }),
		),
	}),
});
const shown = (children: DashboardSidebarProjectChild[]) =>
	stageCounts(children).stages.map(
		({ icon, count, marked }) => `${icon}${count}${marked ? "*" : ""}`,
	);

test("rows count by the stage they are given, whatever their name says", () => {
	const counts = rowStageCounts([
		{ name: "🚨 🏃 Moved to quick", stage: "quick" },
		{ name: "✋ Quick", stage: "quick" },
		{ name: "⭐ No stage", stage: null },
	]);
	expect(counts).toEqual({
		stages: [{ stage: "quick", icon: "✋", count: 2, marked: 1 }],
		total: 3,
	});
});

describe("workspaceStage", () => {
	test("a stage folder decides", () => {
		expect(workspaceStage("🔥 🧠 Pricing", "✋ quick")).toBe("quick");
		expect(workspaceStage("🔨 Build", "⚙️ running")).toBe("running");
		expect(workspaceStage("🚚 Delivery", "⏸ standby")).toBe("scheduled");
		expect(workspaceStage("✉️ Letter", "🕒 scheduled")).toBe("scheduled");
		expect(workspaceStage("🅿️ Parked", "💤 parked")).toBe("later");
		expect(workspaceStage("🅿️ Parked", "💤 later")).toBe("later");
	});

	test("in Pinned or the user's own folder, the name's icon decides", () => {
		expect(workspaceStage("👀 📋 Release notes ⏳ 3h", "📌 pinned")).toBe(
			"review",
		);
		expect(workspaceStage("🚨 🔥 🧠 Design", "🧪 experiments")).toBe("grill");
		expect(workspaceStage("⭐️ ✋ 📝 Draft", null)).toBe("quick");
		expect(workspaceStage("⚙️ 🔨 Old build", null)).toBe("running");
	});

	test("the counts follow the folders' order", () => {
		const counted: readonly string[] = COUNTED_STAGES;
		expect<readonly string[]>([...COUNTED_STAGES]).toEqual(
			FOLDER_ORDER.filter((stage) => counted.includes(stage)),
		);
	});

	test("a name with no stage icon has no stage", () => {
		expect(workspaceStage("🔥 Hot path", null)).toBeNull();
		expect(workspaceStage("local", "📌 pinned")).toBeNull();
		expect(workspaceStage("🚚 Delivery", "⏸ paused")).toBeNull();
	});
});

describe("stageCounts", () => {
	test("counts by folder and by name, in the folders' order", () => {
		const children = [
			folder("📌 pinned", ["👀 📋 Release notes ⏳ 3h", "🏃 🎯 Targets 🟢 40m"]),
			folder("🏃 running", ["🎯 A", "☁️ B", "🔨 C"]),
			folder("✋ quick", ["🧾 Invoices ⏳ 4h", "⚡ Perf ⏳ 3h"]),
			row("🔍 🎨 Mocks 🟢 5m"),
			folder("✅ done", ["🚢 Shipped", "🚢 Also"]),
			folder("🔥 grill", ["🧠 Design"]),
			folder("👀 review", ["📄 A", "📄 B"]),
		];
		expect(shown(children)).toEqual(["✋2", "🔥1", "🔍1", "👀3", "✅2", "🏃4"]);
		expect(stageCounts(children).total).toBe(13);
	});

	test("leaves out Parked but keeps it in the total", () => {
		const counts = stageCounts([
			folder("💤 later", ["🅿️ A", "🅿️ B"]),
			folder("⏸ standby", ["🚚 Delivery"]),
			folder("✋ quick", ["❓ One"]),
		]);
		expect(counts.stages.map((entry) => entry.stage)).toEqual([
			"quick",
			"scheduled",
		]);
		expect(counts.total).toBe(4);
	});

	test("a marked workspace marks its ask stage, and only an ask stage", () => {
		expect(
			shown([
				folder("✋ quick", ["🚨 ❓ Urgent", "❓ Plain"]),
				folder("👀 review", ["📄 Plain"]),
				folder("🏃 running", ["⭐ 🔨 Starred"]),
				row("👀 ⭐ 📄 Marked after the icon"),
			]),
		).toEqual(["✋2*", "👀2*", "🏃1"]);
	});

	test("a collapsed folder counts the same as an open one", () => {
		const rows = ["❓ A ⏳ 1h", "🚨 ❓ B"];
		expect(stageCounts([folder("✋ quick", rows, true)])).toEqual(
			stageCounts([folder("✋ quick", rows, false)]),
		);
	});

	test("a project with no stages has only its total", () => {
		const counts = stageCounts([row("local"), row("📝 Sample article")]);
		expect(counts).toEqual({ stages: [], total: 2 });
		expect(describeStageCounts(counts)).toBe("2 workspaces");
	});

	test("says the counts in words, and as a record with zeros", () => {
		const counts = stageCounts([
			folder("✋ quick", ["🚨 ❓ A", "❓ B"]),
			folder("🏃 running", ["🔨 C"]),
			row("local"),
		]);
		expect(describeStageCounts(counts)).toBe(
			"2 Quick (1 marked), 1 Running · 4 workspaces",
		);
		expect(stageCountsRecord(counts)).toEqual({
			quick: 2,
			grill: 0,
			review: 0,
			peek: 0,
			done: 0,
			running: 1,
			scheduled: 0,
			total: 4,
		});
	});
});

describe("stageFolder", () => {
	test("a count opens its stage's folder, or none where the stage has no folder", () => {
		const children = [
			folder("📌 pinned", ["🔍 🔨 Pinned peek"]),
			folder("✋ quick", ["❓ A"]),
			row("👀 📄 Loose review ⏳ 1h"),
			folder("⚙️ running", ["🔨 B"]),
		];
		expect(stageFolder(children, "quick")?.name).toBe("✋ quick");
		expect(stageFolder(children, "running")?.name).toBe("⚙️ running");
		expect(stageFolder(children, "peek")).toBeNull();
		expect(stageFolder(children, "review")).toBeNull();
	});
});
