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
 * The whole list, 4px closer to the sidebar's edges than upstream's rows put
 * it, bars and all.
 * The insets below are measured inside it.
 */
export const FLEET_LIST_EDGE = "-mx-1";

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
	return `h-[22px] [&_[data-lead]>*]:opacity-60${inset}`;
}

/**
 * A row that is only its name and time. Its name starts at
 * x=40, under its folder's and its project's. A copy's project icon is at x=16,
 * where the project's own icon is.
 */
export function fleetCleanRowClass(isCopy: boolean): string {
	return isCopy ? "pl-2" : "pl-8";
}

/**
 * The time at the end of a row, never narrower than the archive button that
 * covers it. A picked row has its check here, so its icons and name stay put.
 */
export const FLEET_TIME_CELL = "flex min-w-4 shrink-0 justify-end";

/** The agent chips under a row start where its name starts. */
export function fleetChipsClass(
	indentation: DashboardSidebarWorkspaceIndentation | undefined,
	isInSection: boolean,
): string {
	if (indentation === "top-level") return "pl-[20px]";
	return indentation === "grouped" || isInSection ? "pl-[28px]" : "pl-[26px]";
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
 * larger than the rows so projects stand out. It has no
 * bar until pointed at, so the open project's is the only one.
 */
const PROJECT_ROW_CLASS =
	"h-[22px] bg-transparent text-[15px] font-semibold hover:bg-foreground/[0.055] dark:hover:bg-foreground/[0.09]";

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
		return PROJECT_ROW_CLASS;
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
	return `transition-opacity ${isQuiet ? "opacity-50 hover:opacity-100 has-[[data-fleet-open]]:opacity-100 has-[:focus-visible]:opacity-100 has-[[data-state=open]]:opacity-100" : ""}`;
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
	limit = FLEET_FOLDER_LIMIT,
): { label: string } | null {
	if (dragging || total <= limit) return null;
	if (!opened && index === limit - 1)
		return { label: `Show ${total - limit} more` };
	if (opened && index === total - 1) return { label: "Show less" };
	return null;
}

/**
 * What ends a row (its time, or its type mark and Mac) gives its place at the
 * right edge to the archive button, and keeps its width, so nothing beside it moves.
 */
export const FLEET_BUTTONS_HIDE_TYPE =
	"group-hover:invisible group-[:focus-within:not(:focus:not(:focus-visible))]:invisible";

/** The archive button's place: over whatever ends the row at its right edge. */
export const FLEET_ARCHIVE_PLACE = "absolute right-1";

/**
 * The "+" slot in a project's row. While the row's number shows, the slot gives
 * up the 22px the number takes, so the counts stay where they are.
 */
export const FLEET_PLUS_SLOT_CLASS =
	"w-6 shrink-0 transition-[width] duration-150 ease-out motion-reduce:transition-none peer-data-[fleet-number]:w-[2px] peer-data-[fleet-number]:[&>button]:hidden!";
