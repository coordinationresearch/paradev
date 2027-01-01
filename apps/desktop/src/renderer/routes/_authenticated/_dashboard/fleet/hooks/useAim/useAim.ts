import { type MouseEvent, useCallback, useLayoutEffect, useRef } from "react";

/** Rows that came or moved this recently weren't what a click was aimed at. */
const AIM_MS = 500;

/**
 * Whether a click was aimed at the rows on show. `drawn` changes each time they
 * come or move. A press from the keyboard always was.
 */
export function useAim(
	drawn: string | undefined,
): (event: MouseEvent) => boolean {
	const movedAt = useRef(0);
	// biome-ignore lint/correctness/useExhaustiveDependencies: each change of the rows moves them.
	useLayoutEffect(() => {
		movedAt.current = performance.now();
	}, [drawn]);
	return useCallback(
		({ detail }) =>
			detail === 0 || performance.now() - movedAt.current >= AIM_MS,
		[],
	);
}
