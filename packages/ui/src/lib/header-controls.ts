import { cn } from "./utils";

/** A tab in a header row: the open tab is a card, the others are muted text with a hover fill. */
export function headerTabClassName(isActive: boolean): string {
	return cn(
		"flex h-7 items-center rounded-md text-xs transition-colors",
		isActive
			? "bg-[var(--header-tab-selected,var(--card))] text-foreground"
			: "text-muted-foreground hover:bg-fill-hover hover:text-foreground",
	);
}

/** The close button at the end of a header tab. */
export const HEADER_TAB_CLOSE_CLASS =
	"flex size-4 shrink-0 items-center justify-center rounded text-muted-foreground transition-[color,background-color,opacity] hover:bg-fill-hover hover:text-foreground";

/** A square icon button in a header row: back and forward, panel toggles, new tab. */
export const HEADER_ICON_BUTTON_CLASS =
	"flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-fill-hover hover:text-foreground disabled:pointer-events-none disabled:opacity-30";

/** A header row's ⋯: `HEADER_ICON_BUTTON_CLASS` that stays filled while its menu is open. */
export const HEADER_MENU_BUTTON_CLASS = `no-drag ${HEADER_ICON_BUTTON_CLASS} outline-none focus-visible:bg-fill-hover aria-expanded:bg-fill-hover aria-expanded:text-foreground`;

/** The menu a header row's ⋯ opens, and the menus inside it: 28px rows, 2px less than other menus. */
export const HEADER_MENU_CLASS =
	"min-w-[198px] [&_[role^=menuitem]]:gap-2 [&_[role^=menuitem]]:py-[5px]";

/** Stroke for the line icons in header rows. */
export const HEADER_ICON_STROKE_WIDTH = 1.75;
