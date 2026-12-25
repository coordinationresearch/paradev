/**
 * Fleet draws the shell flat:
 * no margin around the window's edge and no rounded
 * cards, only the panels' own one-pixel lines between the sidebar, the open
 * screen and the right panel, and one under the title bar.
 */

/** The row under the title bar, with the line that divides them. */
export const FLEET_SHELL_ROW_CLASS =
	"flex min-h-0 flex-1 border-border border-t";

/** The left sidebar: ResizablePanel draws its right-hand line. */
export const FLEET_SIDEBAR_PANEL_CLASS =
	"h-auto self-stretch bg-sidebar [--sidebar:var(--shell-sidebar)]";

/**
 * The left sidebar's own ground, for what covers its rows. It names the
 * variable because a custom theme repaints the sidebar by matching
 * "shell-sidebar" in the class, and `bg-sidebar` would keep the old color.
 */
export const FLEET_SIDEBAR_GROUND_CLASS = "bg-[var(--shell-sidebar)]";

/** The open screen, or the frame a screen with its own panes draws on. */
export function fleetContentClass(isBare: boolean): string {
	return `relative flex min-h-0 min-w-0 flex-1 ${isBare ? "bg-shell-frame" : "bg-background"}`;
}

/** A workspace's center pane area. */
export const FLEET_CENTER_CLASS = "bg-background";

/** The right panel: ResizablePanel draws its left-hand line. */
export const FLEET_RIGHT_AREA_CLASS = "bg-background";
