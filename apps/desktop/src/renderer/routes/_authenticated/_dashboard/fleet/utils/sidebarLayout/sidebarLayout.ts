import type {
	DashboardSidebarWorkspaceHostType,
	DashboardSidebarWorkspaceIndentation,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { FLEET_HIDDEN, FLEET_INACTIVE } from "../projectTiers";

/**
 * The fork's sidebar layout, as classes an upstream `cn()` call takes last:
 * `cn` is `twMerge(clsx(…))`, so each one here beats the upstream class of the
 * same kind (`h-(--fleet-row)` beats `h-7`). The numbers are from the
 * theme's CSS, which the official app keeps.
 */

/**
 * The whole list, 4px closer to the sidebar's edges than upstream's rows put
 * it, bars and all.
 * The insets below are measured inside it.
 */
export const FLEET_LIST_EDGE = "-mx-1";

/**
 * Every bar has 10px corners at each row height, and stops 1px short of its
 * row's edges, so two that touch are 2px apart. The border
 * is inside the corner, so the box's own corner is 1px taller.
 */
export const FLEET_ROW_SHAPE =
	"rounded-[10px/11px] border-y border-transparent bg-clip-padding";

/**
 * A workspace row: as tall as Settings, Fleet says, over its bar's borders, so
 * a press between two bars isn't lost. It is 20px in from a folder and
 * 12px from a project, and its status symbol at 60%.
 */
export function fleetRowClass(
	indentation: DashboardSidebarWorkspaceIndentation,
): string {
	const inset =
		indentation === "grouped"
			? " pl-5"
			: indentation === "workspace"
				? " pl-3"
				: "";
	return `-my-px h-(--fleet-row) [&_[data-fleet-row-name]]:text-(length:--fleet-row-text) [&_[data-lead]>*]:opacity-60${inset}`;
}

/**
 * A row that is only its name and time. Its emoji starts at
 * x=38, under its project's and folder's names. A copy's
 * project icon is under the project icons, from x=16.
 */
export function fleetCleanRowClass(isCopy: boolean): string {
	return isCopy ? "pl-2" : "pl-[30px]";
}

/** A row's time, right-aligned against its stage. */
export const FLEET_TIME_CELL = "flex shrink-0 justify-end";

/**
 * The stage at the end of a row, as wide as the archive button that covers it.
 * A picked row has its check here, so its time and name stay put.
 */
export const FLEET_STAGE_SLOT =
	"flex h-5 w-4 shrink-0 items-center justify-center";

/** The agent chips under a row start where its name starts. */
export function fleetChipsClass(
	indentation: DashboardSidebarWorkspaceIndentation | undefined,
	isInSection: boolean,
): string {
	if (indentation === "top-level") return "pl-[20px]";
	return indentation === "grouped" || isInSection ? "pl-[28px]" : "pl-[26px]";
}

/**
 * A folder header: bold in the text color, as wide as a project's row,
 * with its emoji under the project's icon, its name under the project's name
 * and its chevron at the right edge.
 */
export const FLEET_FOLDER_HEADER_CLASS = `ml-2 min-h-(--fleet-heading) ${FLEET_ROW_SHAPE} py-0 pl-2 font-bold text-foreground [&>:first-child]:order-last [&>:first-child]:-mr-1`;

/**
 * A project row: one weight heavier than upstream's, and its name 3px
 * larger than the rows, a title over its folders. It has no
 * bar until pointed at, so only the open project has one.
 */
const PROJECT_ROW_CLASS = `h-(--fleet-heading) ${FLEET_ROW_SHAPE} bg-transparent text-(length:--fleet-heading-text) leading-(--fleet-heading) font-semibold hover:bg-foreground/[0.055] dark:hover:bg-foreground/[0.09]`;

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
	return `h-(--fleet-heading) ${FLEET_ROW_SHAPE} text-(length:--fleet-row-text) font-normal transition-[opacity,background-color] hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 ${isActive ? "opacity-100" : fade}`;
}

/**
 * The Priority, Recent, Queue and Sessions headers, drawn as a project's row,
 * and as an inactive one's while it `isEmpty`. It undoes what
 * upstream's section header sets, so it goes last.
 */
export function fleetSectionRowClass(
	isActive = false,
	isEmpty = false,
): string {
	return `mx-2 w-auto gap-0 pr-1 pl-2 text-left text-inherit normal-case tracking-normal ${fleetProjectRowClass(isEmpty ? FLEET_INACTIVE : null, isActive)}`;
}

/**
 * A gap above every project but the first. Each project sits alone in its
 * sortable wrapper, so upstream's `first:mt-0` matches every project and
 * zeroes its `mt-1`; the gap reads the wrapper's place instead.
 */
const PROJECT_SECTION_CLASS = "[:not(:first-child)>&]:mt-(--fleet-section-gap)";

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

/** Over a section that has another above it, as over a project. */
export const FLEET_SECTION_GAP = "not-first:mt-(--fleet-section-gap)";

/**
 * No padding under the lanes above Projects. Projects has no heading,
 * so its first project gets the gap the ones after it have.
 */
export function fleetLaneClass(lane: string, isLast: boolean): string {
	if (lane === "workspaces") return "mt-(--fleet-section-gap)";
	return isLast ? "mt-1.5" : "pb-0";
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
 * What ends a row (its stage, or its type mark and Mac) gives its place at the
 * right edge to the archive button, and keeps its width, so nothing beside it moves.
 */
export const FLEET_BUTTONS_HIDE_TYPE =
	"group-hover:invisible group-[:focus-within:not(:focus:not(:focus-visible))]:invisible";

/**
 * A row whose Mac is gone: all of it gray but the Mac's red icon.
 * Its times share one width, so the icons stand in a column.
 */
export const FLEET_GONE_ROW_CLASS = [
	"[&_[data-fleet-stage-slot]]:opacity-45 [&_[data-fleet-stage-slot]]:grayscale",
	"[&_[data-fleet-row-project]]:opacity-45 [&_[data-fleet-row-project]]:grayscale",
	"[&_[data-fleet-row-name]]:opacity-45 [&_[data-fleet-row-name]]:grayscale",
	"[&_[data-fleet-tag]]:opacity-35 [&_[data-fleet-tag]]:grayscale",
	"[&_[data-fleet-time-cell]]:min-w-8",
].join(" ");

/** Times beside a dot or a crossed-out Mac share one width, so both stand in one column. */
export const FLEET_DOT_ROW_CLASS =
	"has-[:is([data-fleet-dot],[data-fleet-offline]:not(:empty))]:[&_[data-fleet-time-cell]]:min-w-8";

/** What follows a new session's dot in a row with no stage: a time (32px), a 6px gap and a stage (16px) wide. */
export const FLEET_NEW_DOT_END = "min-w-[54px]";

/** The same row while it is open: bright enough to read on the blue. */
export const FLEET_GONE_OPEN_ROW_CLASS =
	"[&_[data-fleet-row-name]]:opacity-75 [&_[data-fleet-tag]]:opacity-60";

/** The archive button's place: over whatever ends the row at its right edge. */
export const FLEET_ARCHIVE_PLACE = "absolute right-1";

/**
 * The place of a project's "+" in By project. It comes and goes with the
 * counts after it (`FleetStageCounts`), and takes no width from the name at rest.
 */
export const FLEET_NEW_SLOT =
	"flex h-5 w-5 shrink-0 items-center justify-center transition-opacity duration-100 header-at-rest:w-0 header-at-rest:opacity-0 header-at-rest:[transition:opacity_100ms,width_0s_100ms_allow-discrete]";

/** A project's icon, and a folder's emoji under it. The name follows 4px after. */
export const FLEET_ICON_SIZE = "size-[18px]";

/** The icon's slot in a project's row. The row's number hides whatever else is in it. */
export const FLEET_ICON_SLOT_CLASS =
	"relative size-[18px] has-[>[data-fleet-number]]:[&>:not([data-fleet-number])]:invisible";
