import { describe, expect, test } from "bun:test";
import { cn } from "@superset/ui/utils";
import { FLEET_HIDDEN, FLEET_INACTIVE } from "../projectTiers";
import {
	FLEET_PROJECT_ROW_HEIGHT,
	fleetChipsClass,
	fleetFolderControl,
	fleetFolderHeaderClass,
	fleetFoldsRow,
	fleetHidesFolder,
	fleetHidesHostGlyph,
	fleetLaneClass,
	fleetProjectRowClass,
	fleetRowClass,
	fleetSectionRowClass,
} from "./sidebarLayout";

/**
 * Each helper goes through `cn()` after upstream's class string as the
 * component has it today. A tailwind-merge change that stops resolving one of
 * these pairs fails here, before a build.
 */
const words = (classes: string) => new Set(classes.split(/\s+/u));
function expectWins(merged: string, wins: string[], loses: string[]) {
	const set = words(merged);
	for (const name of wins) expect(set.has(name)).toBe(true);
	for (const name of loses) expect(set.has(name)).toBe(false);
}

// DashboardSidebarExpandedWorkspaceRow.tsx, the row's inner button.
const ROW = "group relative flex h-7 w-full items-center pr-2";
// DashboardSidebarWorkspaceChips.tsx.
const CHIPS = "flex h-7 items-center gap-1 pr-2";
// DashboardSidebarGroupHeader.tsx, not active.
const HEADER =
	"group ml-1.5 mr-2 flex min-h-7 items-center rounded-md py-1 pr-2 text-[13px] font-medium transition-colors";
const HEADER_IDLE = "text-muted-foreground hover:bg-fill-hover";
// DashboardSidebarProjectRow.tsx.
const PROJECT =
	"group mx-2 flex h-7 items-center rounded-md pl-2 pr-1 text-[13px] font-medium";
// DashboardSidebarSectionHeader.tsx.
const SECTION =
	"group flex h-7 w-full shrink-0 items-center gap-1.5 pl-4 pr-2 text-[10px] font-semibold uppercase tracking-[0.075em] text-muted-foreground transition-colors";
// SortableSidebarLane.tsx.
const LANE = "mt-3 first:mt-0";

describe("the fork's classes win over upstream's", () => {
	test("a workspace row is 22px, 20px in a folder and 14px in a project", () => {
		expectWins(
			cn(ROW, "pl-10", fleetRowClass("grouped")),
			["h-[22px]", "pl-5", "[&_[data-lead]>*]:opacity-60", "pr-2"],
			["h-7", "pl-10"],
		);
		expectWins(
			cn(ROW, "pl-6", fleetRowClass("workspace")),
			["h-[22px]", "pl-3.5"],
			["h-7", "pl-6"],
		);
		expectWins(
			cn(ROW, "pl-2", fleetRowClass("top-level")),
			["h-[22px]", "pl-2"],
			["h-7", "pl-3.5"],
		);
	});

	test("a row in Priority is 40px, for its two lines", () => {
		expectWins(
			cn(ROW, "pl-2", fleetRowClass("top-level")),
			[
				"[[data-fleet-priority-row]_&]:h-10",
				"[[data-fleet-priority-row]_&]:items-start",
				"[[data-fleet-priority-row]_&>.grid]:[container-type:inline-size]",
			],
			[],
		);
	});

	test("the chips under a row follow its name", () => {
		expectWins(
			cn(CHIPS, "pl-[50px]", fleetChipsClass("grouped", true)),
			["pl-[24px]"],
			["pl-[50px]"],
		);
		expectWins(
			cn(CHIPS, "pl-[42px]", fleetChipsClass("workspace", false)),
			["pl-[26px]"],
			["pl-[42px]"],
		);
		expectWins(
			cn(CHIPS, "pl-[26px]", fleetChipsClass("top-level", false)),
			["pl-[20px]"],
			["pl-[26px]"],
		);
	});

	test("a folder header is 22px, bold, in the text color, at x=40", () => {
		expectWins(
			cn(HEADER, HEADER_IDLE, "pl-6", fleetFolderHeaderClass("workspace")),
			[
				"min-h-[22px]",
				"py-0",
				"font-bold",
				"text-foreground",
				"pl-2.5",
				"text-[13px]",
				"hover:bg-fill-hover",
			],
			["min-h-7", "py-1", "font-medium", "text-muted-foreground", "pl-6"],
		);
		expectWins(
			cn(HEADER, HEADER_IDLE, "pl-2", fleetFolderHeaderClass("top-level")),
			["min-h-[22px]", "pl-2"],
			["min-h-7"],
		);
	});

	test("a project row is 22px, semibold, and 2px larger than the rows", () => {
		expectWins(
			cn(PROJECT, "hover:bg-fill-hover", fleetProjectRowClass("work", false)),
			[`h-[${FLEET_PROJECT_ROW_HEIGHT}px]`, "font-semibold", "text-[15px]"],
			["h-7", "font-medium", "text-[13px]"],
		);
	});

	test("a project row has a bar, stronger on the open project; faded tiers have none", () => {
		expectWins(
			cn(PROJECT, "hover:bg-fill-hover", fleetProjectRowClass("work", false)),
			["bg-foreground/[0.055]", "dark:bg-foreground/[0.09]"],
			["hover:bg-fill-hover"],
		);
		expectWins(
			cn(
				PROJECT,
				"bg-fill-selected hover:bg-fill-selected",
				fleetProjectRowClass("work", true),
			),
			["bg-foreground/[0.12]", "dark:bg-foreground/[0.18]"],
			["bg-fill-selected", "hover:bg-fill-selected"],
		);
		for (const tier of [FLEET_INACTIVE, FLEET_HIDDEN])
			expect(fleetProjectRowClass(tier, false)).not.toContain("bg-foreground");
	});

	test.each([
		[FLEET_INACTIVE, "opacity-50"],
		[FLEET_HIDDEN, "opacity-45"],
	])("a %s row is small and faded, unless it holds the open workspace", (tier, fade) => {
		expectWins(
			cn(PROJECT, fleetProjectRowClass(tier, false)),
			["h-[22px]", "font-normal", "text-[13px]", fade, "hover:opacity-100"],
			["h-7", "font-medium"],
		);
		expectWins(
			cn(PROJECT, fleetProjectRowClass(tier, true)),
			["opacity-100"],
			[fade],
		);
	});

	test("lanes above Projects lose their bottom padding; the rest get 6px above", () => {
		expectWins(
			cn(LANE, "pb-1", fleetLaneClass("sessions", false)),
			["pb-0", "mt-3", "first:mt-0"],
			["pb-1"],
		);
		expectWins(
			cn(LANE, false, fleetLaneClass("workspaces", false)),
			["mt-1.5", "first:mt-0"],
			["mt-3"],
		);
		expectWins(
			cn(LANE, "pb-8", fleetLaneClass("sessions", true)),
			["mt-1.5", "pb-8"],
			["mt-3"],
		);
	});
});

describe("fleetHidesHostGlyph", () => {
	test("hides only the monitor for another Mac", () => {
		expect(fleetHidesHostGlyph("remote-device")).toBe(true);
		expect(fleetHidesHostGlyph("cloud")).toBe(false);
		expect(fleetHidesHostGlyph("local-device")).toBe(false);
	});
});

describe("fleetHidesFolder", () => {
	test("an empty folder hides until a drag starts", () => {
		expect(fleetHidesFolder(0, false)).toBe(true);
		expect(fleetHidesFolder(0, true)).toBe(false);
		expect(fleetHidesFolder(1, false)).toBe(false);
	});
});

describe("fleetFoldsRow and fleetFolderControl", () => {
	test("a folder over 10 rows shows 10, then Show N more", () => {
		expect(fleetFoldsRow(9, 17, false, false)).toBe(false);
		expect(fleetFoldsRow(10, 17, false, false)).toBe(true);
		expect(fleetFolderControl(9, 17, false, false)).toEqual({
			label: "Show 7 more",
		});
		expect(fleetFolderControl(16, 17, false, false)).toBeNull();
	});
	test("opened, every row shows, then Show less", () => {
		expect(fleetFoldsRow(16, 17, true, false)).toBe(false);
		expect(fleetFolderControl(9, 17, true, false)).toBeNull();
		expect(fleetFolderControl(16, 17, true, false)).toEqual({
			label: "Show less",
		});
	});
	test("10 rows or fewer, and any drag, fold nothing and show no control", () => {
		expect(fleetFoldsRow(9, 10, false, false)).toBe(false);
		expect(fleetFolderControl(9, 10, false, false)).toBeNull();
		expect(fleetFoldsRow(12, 17, false, true)).toBe(false);
		expect(fleetFolderControl(9, 17, false, true)).toBeNull();
	});
});

test("the Priority and Sessions headers take a project row's look", () => {
	const project = fleetProjectRowClass(null, false).split(" ");
	expectWins(
		cn(SECTION, fleetSectionRowClass()),
		[...project, "mx-2", "w-auto", "normal-case", "text-inherit"],
		["h-7", "w-full", "uppercase", "text-[10px]", "text-muted-foreground"],
	);
});
