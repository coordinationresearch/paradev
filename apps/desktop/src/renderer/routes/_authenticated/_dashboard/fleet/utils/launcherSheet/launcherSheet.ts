/**
 * The launcher's panel, for ⌘N and ⌘K: one sheet of glass with the launcher's
 * corners and no drawn edge. The dimmed app behind is nearly black in dark mode,
 * so it's brightened there, under a tint deep enough to read over a white page.
 * Any brighter and the red in the user's orange messages clips, which turns them green.
 * `FleetSheetGlass` draws the filter it names.
 * Its top stays put, so the field doesn't move as rows come under it, and sits
 * higher in a short window, where the rows need the room.
 */
export const LAUNCHER_SHEET_CLASS =
	"[--sheet-top:max(16px,min(30vh,100vh-460px))] top-(--sheet-top) max-w-[640px] translate-y-0 gap-0 rounded-[22px] border-0 bg-popover/60 p-0 shadow-2xl [backdrop-filter:blur(24px)_url(#fleet-sheet-solid)_saturate(1.5)] sm:max-w-[640px] dark:bg-popover/80 dark:[backdrop-filter:blur(24px)_url(#fleet-sheet-solid)_brightness(2)_contrast(0.75)_saturate(1.5)] dark:[--secondary:color-mix(in_oklab,var(--foreground)_10%,transparent)]";

/** The field and rows in the sheet, for a cmdk `Command`. */
export const LAUNCHER_LIST_CLASS =
	"bg-transparent [&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group]]:px-2.5 [&_[cmdk-group]:last-child]:pb-2.5 [&_[cmdk-item][data-selected=true]]:bg-foreground/10 [&_[cmdk-item]]:px-2.5 [&_[cmdk-list]]:max-h-[min(500px,calc(100vh-var(--sheet-top)-5rem))] [&_[data-slot=command-input]]:h-15 [&_[data-slot=command-input]]:text-xl [&_[data-slot=command-input]]:placeholder:text-muted-foreground/50 [&_[data-slot=command-input-wrapper]]:h-15 [&_[data-slot=command-input-wrapper]]:gap-3 [&_[data-slot=command-input-wrapper]]:border-foreground/10 [&_[data-slot=command-input-wrapper]]:px-5";

export const GO_TO_PLACEHOLDER = "Go to a session…";
