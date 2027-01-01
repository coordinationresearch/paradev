/**
 * One floating group in a header row that has no ground of its own. It is solid:
 * Chromium 152 on macOS can leave a `backdrop-filter`, and the pane around it, out
 * of a frame, and the desktop then flashes through the window.
 */
export const HEADER_PILL_CLASS =
	"no-drag flex h-[26px] min-w-0 shrink-0 items-center rounded-full border border-foreground/12 bg-[var(--fleet-pill,var(--popover))] p-px text-xs";

/** `HEADER_PILL_CLASS` for a place whose content comes and goes: it shows only around a visible button. */
export const HEADER_PILL_SLOT_CLASS =
	"no-drag flex h-[26px] min-w-0 shrink-0 items-center rounded-full border border-transparent text-xs has-[button:not([data-pill-anchor])]:border-foreground/12 has-[button:not([data-pill-anchor])]:bg-[var(--fleet-pill,var(--popover))] has-[button:not([data-pill-anchor])]:p-px";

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
