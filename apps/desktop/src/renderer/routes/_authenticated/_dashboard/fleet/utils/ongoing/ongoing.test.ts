import { describe, expect, test } from "bun:test";
import type { DashboardSidebarProjectChild } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import {
	makeSection,
	makeWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/testProjectFixtures";
import { hasOngoingWork } from "./ongoing";

const row = (name: string): DashboardSidebarProjectChild => ({
	type: "workspace",
	workspace: makeWorkspace({ id: name, name }),
});
const folder = (
	name: string,
	rows: string[],
): DashboardSidebarProjectChild => ({
	type: "section",
	section: makeSection({
		id: name,
		name,
		workspaces: rows.map((id) => makeWorkspace({ id, name: id })),
	}),
});
const idle = () => false;

describe("hasOngoingWork", () => {
	test.each([
		["no workspaces", []],
		["plain checkouts", [row("main"), row("local")]],
		[
			"only Done and Parked",
			[folder("✅ done", ["a"]), folder("💤 parked", ["b"])],
		],
		["an empty Running folder", [folder("🏃 running", [])]],
	])("%s: nothing ongoing", (_, children) => {
		expect(hasOngoingWork(children, idle)).toBe(false);
	});

	test.each([
		["a Quick folder", [row("main"), folder("✋ quick", ["a"])]],
		["a Scheduled folder", [folder("🕒 scheduled", ["a"])]],
		["the older Standby folder", [folder("⏸ standby", ["a"])]],
		["a stage icon in the user's own folder", [folder("🧪 tests", ["👀 📋 Notes"])]],
	])("%s: ongoing", (_, children) => {
		expect(hasOngoingWork(children, idle)).toBe(true);
	});

	test("a busy agent makes a plain checkout ongoing", () => {
		expect(hasOngoingWork([row("main")], (id) => id === "main")).toBe(true);
	});
});
