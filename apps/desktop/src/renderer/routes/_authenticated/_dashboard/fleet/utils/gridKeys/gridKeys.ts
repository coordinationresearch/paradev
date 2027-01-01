import { matchesChord } from "shared/hotkey-chord";

export type GridAction =
	| { type: "focus"; slot: number }
	| { type: "tile"; step: 1 | -1 }
	| { type: "view"; step: 1 | -1 }
	| { type: "flip" }
	| { type: "open" }
	| { type: "skip" }
	| { type: "answer" }
	| { type: "back" };

/** The app's own shortcuts the grid answers to, as the user has them bound. */
export interface GridBindings {
	previousView: readonly string[];
	nextView: readonly string[];
	previousTile: readonly string[];
	nextTile: readonly string[];
	flip: readonly string[];
}

export const GRID_TOGGLE_CHORD = "meta+shift+f";
export const GRID_FLIP_CHORD = "meta+l";
// Not ⌘⇧Return: a global shortcut can take it before any app does.
const OPEN_CHORD = "meta+enter";
export const GRID_SKIP_CHORD = "meta+shift+x";
export const GRID_ANSWER_CHORD = "alt+enter";
export const GRID_BACK_CHORD = "meta+z";

export const GRID_TILE_CHORDS = ["meta+1", "meta+2", "meta+3", "meta+4"];

/** ⌘⇧F opens the grid from any screen, and leaves it again. */
export function isGridToggle(event: KeyboardEvent): boolean {
	return matchesChord(event, GRID_TOGGLE_CHORD);
}

export function gridAction(
	event: KeyboardEvent,
	bindings: GridBindings,
): GridAction | null {
	const isOneOf = (chords: readonly string[]) =>
		chords.some((chord) => matchesChord(event, chord));

	if (isOneOf([OPEN_CHORD])) return { type: "open" };
	if (isOneOf([GRID_SKIP_CHORD])) return { type: "skip" };
	if (isOneOf([GRID_ANSWER_CHORD])) return { type: "answer" };
	if (isOneOf([GRID_BACK_CHORD])) return { type: "back" };
	for (const [slot, chord] of GRID_TILE_CHORDS.entries()) {
		if (event.code === `Digit${slot + 1}` && isOneOf([chord])) {
			return { type: "focus", slot };
		}
	}
	if (isOneOf([GRID_FLIP_CHORD, ...bindings.flip])) return { type: "flip" };
	if (isOneOf(bindings.previousView)) return { type: "view", step: -1 };
	if (isOneOf(bindings.nextView)) return { type: "view", step: 1 };
	if (isOneOf(bindings.previousTile)) return { type: "tile", step: -1 };
	if (isOneOf(bindings.nextTile)) return { type: "tile", step: 1 };
	return null;
}

/** The next tile with a session in it, in number order. */
export function steppedSlot(
	slots: readonly (string | null)[],
	from: number | null,
	step: 1 | -1,
): number | null {
	const start = from ?? (step > 0 ? -1 : slots.length);
	for (let moved = 1; moved <= slots.length; moved++) {
		const slot =
			(((start + step * moved) % slots.length) + slots.length) % slots.length;
		if (slots[slot] != null) return slot;
	}
	return null;
}
