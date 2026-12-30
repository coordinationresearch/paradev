/**
 * Fleet draws the shell flat:
 * no margin around the window's edge and no rounded
 * cards, only the panels' own one-pixel lines between the sidebar, the open
 * screen and the right panel. They run to the window's top: the title bar's
 * parts share their grounds, with no line under it.
 */

/** The row under the title bar. */
export const FLEET_SHELL_ROW_CLASS = "flex min-h-0 flex-1";

/**
 * The left sidebar: ResizablePanel draws its right-hand line. Its ground is a
 * veil over the window's glass, or solid without it (globals.css).
 */
export const FLEET_SIDEBAR_PANEL_CLASS =
	"h-auto self-stretch bg-[var(--fleet-sidebar-ground)]";

/** The part of the title bar over the open sidebar. */
export const FLEET_SIDEBAR_HEAD_CLASS =
	"border-border border-r bg-[var(--fleet-sidebar-ground)]";

/** The open screen, or the frame a screen with its own panes draws on. */
export function fleetContentClass(isBare: boolean): string {
	return `relative flex min-h-0 min-w-0 flex-1 ${isBare ? "bg-shell-frame" : "bg-background"}`;
}

/** A workspace's center pane area. */
export const FLEET_CENTER_CLASS = "bg-background";

/** The right panel: ResizablePanel draws its left-hand line. */
export const FLEET_RIGHT_AREA_CLASS = "bg-background";
