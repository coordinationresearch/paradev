import { getDispatchChord } from "renderer/hotkeys/hooks/useBinding/useBinding";
import type { HotkeyId } from "renderer/hotkeys/registry";
import { canonicalizeChord } from "shared/hotkey-chord";
import { create } from "zustand";
import {
	GRID_ANSWER_CHORD,
	GRID_BACK_CHORD,
	GRID_FLIP_CHORD,
	GRID_SKIP_CHORD,
	GRID_TILE_CHORDS,
	GRID_TOGGLE_CHORD,
	type GridBindings,
} from "../gridKeys";

const chordsOf = (...ids: HotkeyId[]) =>
	ids.flatMap((id) => getDispatchChord(id) ?? []);

export const gridBindings = (): GridBindings => ({
	previousView: chordsOf("PREV_TAB", "PREV_TAB_ALT", "PREV_RIGHT_SIDEBAR_TAB"),
	nextView: chordsOf("NEXT_TAB", "NEXT_TAB_ALT", "NEXT_RIGHT_SIDEBAR_TAB"),
	previousTile: chordsOf("PREV_WORKSPACE"),
	nextTile: chordsOf("NEXT_WORKSPACE"),
	flip: chordsOf("TOGGLE_SIDEBAR"),
});

interface GridShown {
	/** Whether the grid is on screen. */
	isShown: boolean;
	/** ⌘Z can still stop an answer. */
	canUndo: boolean;
}

export const useGridShownStore = create<GridShown>()(() => ({
	isShown: false,
	canUndo: false,
}));

/**
 * The grid's keys that an embedded page or website hands back to the window.
 * ⌘Return isn't one: a page's comment box and a website's Send use it. ⌘Z is
 * one only while it can stop an answer.
 */
export function gridForwardedChords(): string[] {
	const { isShown, canUndo } = useGridShownStore.getState();
	if (!isShown) return [GRID_TOGGLE_CHORD];
	const { previousTile, nextTile } = gridBindings();
	return [
		GRID_TOGGLE_CHORD,
		GRID_ANSWER_CHORD,
		GRID_FLIP_CHORD,
		GRID_SKIP_CHORD,
		...(canUndo ? [GRID_BACK_CHORD] : []),
		...GRID_TILE_CHORDS,
		...previousTile,
		...nextTile,
	].map(canonicalizeChord);
}
