import { describe, expect, test } from "bun:test";
import { cn } from "@superset/ui/utils";
import { FLEET_HIDDEN, FLEET_INACTIVE } from "../projectTiers";
import {
	FLEET_FOLDER_HEADER_CLASS,
	FLEET_ROW_SHAPE,
	fleetChipsClass,
	fleetFolderControl,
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
	test("every bar has the same corners, whatever corners upstream gives it", () => {
		for (const [upstream, fork] of [
			["relative mx-2 rounded-md", FLEET_ROW_SHAPE],
			[PROJECT, fleetProjectRowClass(null, false)],
			[PROJECT, fleetProjectRowClass(FLEET_INACTIVE, false)],
			[SECTION, fleetSectionRowClass()],
			[HEADER, FLEET_FOLDER_HEADER_CLASS],
		])
			expectWins(cn(upstream, fork), ["rounded-[10px/11px]"], ["rounded-md"]);
	});

	test("a workspace row has the picked height, 20px in a folder and 12px in a project", () => {
		expectWins(
			cn(ROW, "pl-10", fleetRowClass("grouped")),
			["h-(--fleet-row)", "pl-5", "[&_[data-lead]>*]:opacity-60", "pr-2"],
			["h-7", "pl-10"],
		);
		expectWins(
			cn(ROW, "pl-6", fleetRowClass("workspace")),
			["h-(--fleet-row)", "pl-3"],
			["h-7", "pl-6"],
		);
		expectWins(
			cn(ROW, "pl-2", fleetRowClass("top-level")),
			["h-(--fleet-row)", "pl-2"],
			["h-7", "pl-3"],
		);
	});

	test("the chips under a row follow its name", () => {
		expectWins(
			cn(CHIPS, "pl-[50px]", fleetChipsClass("grouped", true)),
			["pl-[28px]"],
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

	test("a folder header is bold, in the text color, its chevron last", () => {
		expectWins(
			cn(HEADER, HEADER_IDLE, "pl-6", FLEET_FOLDER_HEADER_CLASS),
			[
				"min-h-(--fleet-heading)",
				"py-0",
				"font-bold",
				"text-foreground",
				"pl-2",
				"ml-2",
				"text-[13px]",
				"hover:bg-fill-hover",
				"[&>:first-child]:order-last",
			],
			[
				"min-h-7",
				"py-1",
				"font-medium",
				"text-muted-foreground",
				"pl-6",
				"ml-1.5",
			],
		);
	});

	test("a project row is semibold and larger than the rows", () => {
		expectWins(
			cn(PROJECT, "hover:bg-fill-hover", fleetProjectRowClass("work", false)),
			[
				"h-(--fleet-heading)",
				"font-semibold",
				"text-(length:--fleet-heading-text)",
				"leading-(--fleet-heading)",
			],
			["h-7", "font-medium", "text-[13px]"],
		);
	});

	test("a project row has no bar until pointed at", () => {
		expectWins(
			cn(
				PROJECT,
				"bg-fill-selected hover:bg-fill-selected",
				fleetProjectRowClass("work", true),
			),
			["bg-transparent", "hover:bg-foreground/[0.055]"],
			["bg-fill-selected", "hover:bg-fill-selected"],
		);
	});

	test.each([
		[FLEET_INACTIVE, "opacity-50"],
		[FLEET_HIDDEN, "opacity-45"],
	])("a %s row is small and faded, unless it holds the open workspace", (tier, fade) => {
		expectWins(
			cn(PROJECT, fleetProjectRowClass(tier, false)),
			[
				"h-(--fleet-heading)",
				"font-normal",
				"text-(length:--fleet-row-text)",
				fade,
				"hover:opacity-100",
			],
			["h-7", "font-medium"],
		);
		expectWins(
			cn(PROJECT, fleetProjectRowClass(tier, true)),
			["opacity-100"],
			[fade],
		);
	});

	test("lanes above Projects lose their bottom padding, and Projects keeps a project's gap", () => {
		expectWins(
			cn(LANE, "pb-1", fleetLaneClass("sessions", false)),
			["pb-0", "mt-3", "first:mt-0"],
			["pb-1"],
		);
		expectWins(
			cn(LANE, false, fleetLaneClass("workspaces", false)),
			["mt-(--fleet-section-gap)", "first:mt-0"],
			["mt-3", "mt-1.5"],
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
