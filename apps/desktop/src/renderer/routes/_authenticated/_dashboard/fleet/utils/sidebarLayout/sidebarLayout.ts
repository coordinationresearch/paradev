import type {
	DashboardSidebarWorkspaceHostType,
	DashboardSidebarWorkspaceIndentation,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { FLEET_HIDDEN, FLEET_INACTIVE } from "../projectTiers";

/**
 * The fork's sidebar layout, as classes an upstream `cn()` call takes last:
 * `cn` is `twMerge(clsx(…))`, so each one here beats the upstream class of the
 * same kind (`h-[22px]` beats `h-7`). The numbers are from the
 * theme's CSS, which the official app keeps.
 */

/**
 * A row in Priority is 40px for its two lines, with the
 * status symbol and the Mac icon level with the first.
 */
const TWO_LINE_ROW =
	"[[data-fleet-priority-row]_&]:h-10 [[data-fleet-priority-row]_&]:items-start [[data-fleet-priority-row]_&]:pt-1 [[data-fleet-priority-row]_&>.grid]:items-start [[data-fleet-priority-row]_&>.grid]:[container-type:inline-size] [[data-fleet-priority-row]_&>.grid>:last-child]:-mt-0.5";

/**
 * A workspace row: 22px tall, 20px in from a folder and
 * 14px from a project, and its status symbol at 60%.
 */
export function fleetRowClass(
	indentation: DashboardSidebarWorkspaceIndentation,
): string {
	const inset =
		indentation === "grouped"
			? " pl-5"
			: indentation === "workspace"
				? " pl-3.5"
				: "";
	return `h-[22px] [&_[data-lead]>*]:opacity-60${inset} ${TWO_LINE_ROW}`;
}

/** The agent chips under a row start where its name starts. */
export function fleetChipsClass(
	indentation: DashboardSidebarWorkspaceIndentation | undefined,
	isInSection: boolean,
): string {
	if (indentation === "top-level")
		return "pl-[20px] [[data-fleet-priority-row]_&]:pl-[48px]";
	return indentation === "grouped" || isInSection ? "pl-[24px]" : "pl-[26px]";
}

/**
 * A folder header: 22px and bold in the text color, its label at x=40 under
 * the project's name.
 */
export function fleetFolderHeaderClass(
	indentation: Exclude<
		DashboardSidebarWorkspaceIndentation,
		"grouped"
	> = "workspace",
): string {
	const base = "min-h-[22px] py-0 font-bold text-foreground";
	return indentation === "top-level" ? base : `${base} pl-2.5`;
}

/**
 * A project row: 22px, one weight heavier than upstream's, and its name 2px
 * larger than the rows so projects stand out, on a soft
 * bar that sets each project apart from the one above.
 */
const PROJECT_ROW_CLASS = "h-[22px] text-[15px] font-semibold";

/** The bar, stronger under the pointer and strongest on the open project. */
const PROJECT_BAR_CLASS =
	"bg-foreground/[0.055] hover:bg-foreground/[0.085] dark:bg-foreground/[0.09] dark:hover:bg-foreground/[0.13]";
const PROJECT_BAR_ACTIVE_CLASS =
	"bg-foreground/[0.12] hover:bg-foreground/[0.12] dark:bg-foreground/[0.18] dark:hover:bg-foreground/[0.18]";

/** `PROJECT_ROW_CLASS`'s height in px, which the pinned headers stack by. */
export const FLEET_PROJECT_ROW_HEIGHT = 22;

/**
 * A project row in its tier. Inactive and
 * Hidden rows are the workspace rows' size and faded until pointed at, or
 * while one holds the open workspace or an open menu.
 */
export function fleetProjectRowClass(
	groupId: string | null,
	isActive: boolean,
): string {
	if (groupId !== FLEET_INACTIVE && groupId !== FLEET_HIDDEN)
		return `${PROJECT_ROW_CLASS} ${isActive ? PROJECT_BAR_ACTIVE_CLASS : PROJECT_BAR_CLASS}`;
	const fade = groupId === FLEET_INACTIVE ? "opacity-50" : "opacity-45";
	return `h-[22px] text-[13px] font-normal transition-[opacity,background-color] hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 ${isActive ? "opacity-100" : fade}`;
}

/**
 * The Priority and Sessions headers, drawn as a project's row.
 * It undoes what upstream's section header sets, so it goes last.
 */
export function fleetSectionRowClass(isActive = false): string {
	return `mx-2 w-auto gap-0 rounded-md pr-1 pl-2 text-left text-inherit normal-case tracking-normal ${fleetProjectRowClass(null, isActive)}`;
}

/**
 * 12px above every project but the first. Each project sits alone in its
 * sortable wrapper, so upstream's `first:mt-0` matches every project and
 * zeroes its `mt-1`; the gap reads the wrapper's place instead.
 */
const PROJECT_SECTION_CLASS = "[:not(:first-child)>&]:mt-3";

/** Inactive and Hidden rows sit close together, with no gap. */
export function fleetProjectSectionClass(
	groupId: string | null,
): string | undefined {
	return groupId === FLEET_INACTIVE || groupId === FLEET_HIDDEN
		? undefined
		: PROJECT_SECTION_CLASS;
}

/**
 * A project in Projects with nothing ongoing is at 50%, as Inactive is, until
 * pointed at or while a menu in it is open. The other tiers
 * fade their own rows.
 */
export function fleetQuietProjectClass(
	groupId: string | null,
	isQuiet: boolean,
): string | undefined {
	if (groupId === FLEET_INACTIVE || groupId === FLEET_HIDDEN) return undefined;
	return `transition-opacity ${isQuiet ? "opacity-50 hover:opacity-100 has-[:focus-visible]:opacity-100 has-[[data-state=open]]:opacity-100" : ""}`;
}

/** No padding under the lanes above Projects, 6px over the rest. */
export function fleetLaneClass(lane: string, isLast: boolean): string {
	return !isLast && lane !== "workspaces" ? "pb-0" : "mt-1.5";
}

/**
 * Upstream's monitor for a workspace on another Mac never says which Mac, so
 * `FleetMacMark` draws that Mac instead, and says when it doesn't answer.
 * Cloud keeps its glyph.
 */
export function fleetHidesHostGlyph(
	hostType: DashboardSidebarWorkspaceHostType,
): boolean {
	return hostType === "remote-device";
}

/**
 * Another Mac's icon fills the archive button's 20px slot, 4px closer to the
 * name than the row's gap puts it.
 */
export function fleetHostSlotClass(
	hostType: DashboardSidebarWorkspaceHostType,
): string {
	return hostType === "remote-device" ? "-ml-1" : "";
}

/**
 * A folder with no sessions stays out of the sidebar,
 * except during a drag, so a row can still be
 * dropped into it.
 */
export function fleetHidesFolder(
	workspaceCount: number,
	dragging: boolean,
): boolean {
	return workspaceCount === 0 && !dragging;
}

/** Rows a folder shows before "Show N more". */
export const FLEET_FOLDER_LIMIT = 10;

/**
 * Whether the row at `index` of a folder holding `total` rows is folded away
 * behind "Show N more". Every row shows while the folder is opened up and
 * during a drag, so a row can still be dropped anywhere.
 */
export function fleetFoldsRow(
	index: number,
	total: number,
	opened: boolean,
	dragging: boolean,
): boolean {
	return (
		!opened &&
		!dragging &&
		total > FLEET_FOLDER_LIMIT &&
		index >= FLEET_FOLDER_LIMIT
	);
}

/**
 * The control after the row at `index`: "Show N more" after the last row
 * shown, "Show less" after the last row of an opened folder, else nothing.
 */
export function fleetFolderControl(
	index: number,
	total: number,
	opened: boolean,
	dragging: boolean,
): { label: string } | null {
	if (dragging || total <= FLEET_FOLDER_LIMIT) return null;
	if (!opened && index === FLEET_FOLDER_LIMIT - 1)
		return { label: `Show ${total - FLEET_FOLDER_LIMIT} more` };
	if (opened && index === total - 1) return { label: "Show less" };
	return null;
}

/** The type mark gives its place at the right edge to the row's hover buttons. */
export const FLEET_BUTTONS_HIDE_TYPE =
	"group-hover:hidden group-[:focus-within:not(:focus:not(:focus-visible))]:hidden";
