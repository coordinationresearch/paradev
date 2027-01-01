import type { AnimationEvent } from "react";

/** The panel of every menu and popover, as the app draws them. */
export const MENU_PANEL_CLASS =
	"bg-popover text-popover-foreground z-50 rounded-[16px] border-[0.5px] border-(--menu-line) shadow-(--menu-shadow) outline-hidden";

/** A menu's row: 30px tall with a 13px line, its corners concentric with the panel's. */
export const MENU_ROW_CLASS =
	"gap-2.5 rounded-[12px] px-2 py-1.5 text-[13px]/[18px]";

/** The caption over a group of rows. */
export const MENU_LABEL_CLASS =
	"text-muted-foreground px-2 pt-1.5 pb-0.5 text-xs";

/** The least room between a panel's corner and its pointer. */
export const MENU_POINTER_PADDING = 16;

/** A panel with a pointer sits this far past the pointer's point. */
export const menuOffset = (pointer: boolean, offset: number) =>
	pointer ? Math.min(offset, 2) : offset;

/** A panel with a pointer can't scroll while it opens, so a row focused then is brought into view after. */
export function revealFocusedRow(event: AnimationEvent<HTMLElement>) {
	const panel = event.currentTarget;
	if (event.target !== panel || event.animationName !== "menu-unclip") return;
	const row = document.activeElement;
	if (row !== panel && panel.contains(row))
		row?.scrollIntoView({ block: "nearest" });
}
