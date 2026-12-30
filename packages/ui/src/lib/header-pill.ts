/** One floating group in a header row that has no ground of its own. */
export const HEADER_PILL_CLASS =
	"no-drag flex h-[26px] min-w-0 shrink-0 items-center rounded-full border border-foreground/12 bg-popover/70 p-px text-xs backdrop-blur-xl backdrop-saturate-150";

/** `HEADER_PILL_CLASS` for a place whose content comes and goes: it shows only around a visible button. */
export const HEADER_PILL_SLOT_CLASS =
	"no-drag flex h-[26px] min-w-0 shrink-0 items-center rounded-full border border-transparent text-xs has-[button:not([data-pill-anchor])]:border-foreground/12 has-[button:not([data-pill-anchor])]:bg-popover/70 has-[button:not([data-pill-anchor])]:p-px has-[button:not([data-pill-anchor])]:backdrop-blur-xl has-[button:not([data-pill-anchor])]:backdrop-saturate-150";

/** A button that holds the place of a menu another control opens, with `data-pill-anchor`. */
export const HEADER_PILL_ANCHOR_CLASS =
	"invisible absolute m-0 h-[22px] w-0 min-w-0 overflow-hidden p-0!";

/** A choice or button inside a header pill. */
export function headerPillItemClassName(isSelected: boolean): string {
	return isSelected
		? "flex h-[22px] items-center rounded-full bg-foreground/15 text-xs text-foreground transition-colors"
		: "flex h-[22px] items-center rounded-full text-xs text-muted-foreground transition-colors hover:bg-foreground/8 hover:text-foreground";
}

/** `HEADER_PILL_CLASS` around 28px header buttons: it makes them its own size. */
export const HEADER_PILL_BUTTONS_CLASS = `${HEADER_PILL_CLASS} [&_button]:mx-0 [&_button]:h-[22px] [&_button]:rounded-full [&_button]:ring-0`;

/** An icon button that is a header pill by itself, a circle. */
export const HEADER_PILL_ICON_BUTTON_CLASS =
	"flex size-[22px] items-center justify-center rounded-full text-muted-foreground outline-none transition-colors hover:bg-foreground/8 hover:text-foreground focus-visible:bg-foreground/8 aria-expanded:bg-foreground/15 aria-expanded:text-foreground";
