import {
	type KeyboardEvent,
	type PointerEvent,
	useCallback,
	useEffect,
	useRef,
} from "react";

export interface PickedRow {
	selectedValue: string | undefined;
	onSelectedValueChange: (value: string) => void;
	/** The user moved the pick since the query last changed. */
	hasMoved: () => boolean;
}

/** The keys cmdk moves the pick with. */
const MOVES = new Set(["ArrowUp", "ArrowDown", "Home", "End"]);
const CTRL_MOVES = new Set(["n", "p", "j", "k"]);

/** Whether the user moved the pick with the keyboard or the mouse. */
export function usePickMoves(query: string) {
	const moved = useRef({ query, isMoved: false });
	if (moved.current.query !== query) moved.current = { query, isMoved: false };
	const noteKey = useCallback((event: KeyboardEvent) => {
		if (MOVES.has(event.key) || (event.ctrlKey && CTRL_MOVES.has(event.key))) {
			moved.current.isMoved = true;
		}
	}, []);
	const notePointer = useCallback((event: PointerEvent) => {
		if (event.target instanceof Element && event.target.closest("[cmdk-item]"))
			moved.current.isMoved = true;
	}, []);
	const hasMoved = useCallback(() => moved.current.isMoved, []);
	return { noteKey, notePointer, hasMoved };
}

/**
 * Fleet: cmdk picks the first row when the query changes, and keeps that row
 * when later results put another above it. Return then opens the wrong one, so
 * the pick moves to the new first row unless the user has moved it.
 */
export function useFirstRowStaysPicked(
	picked: PickedRow | undefined,
	first: string | undefined,
	query: string,
): void {
	const latest = useRef(picked);
	latest.current = picked;
	const seen = useRef({ query, first });
	useEffect(() => {
		const before = seen.current;
		seen.current = { query, first };
		if (!query || !first || before.query !== query) return;
		if (before.first === first) return;
		const now = latest.current;
		if (!now || now.hasMoved()) return;
		// With no first row before, cmdk picked one from the results below.
		if (before.first && now.selectedValue !== before.first) return;
		now.onSelectedValueChange(first);
	}, [query, first]);
}
