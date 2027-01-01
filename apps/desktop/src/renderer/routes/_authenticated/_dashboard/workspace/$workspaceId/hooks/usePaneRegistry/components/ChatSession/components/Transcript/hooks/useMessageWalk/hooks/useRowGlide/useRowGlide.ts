import { useCallback, useEffect, useRef } from "react";

/** How long two thirds of the way takes. */
const EASE_MS = 60;
/** Rows that come into view get their real height within these. */
const SETTLE_FRAMES = 12;

/** Where a row starts, from the top of what the viewport scrolls. */
const startOf = (row: HTMLElement, viewport: HTMLElement) =>
	row.getBoundingClientRect().top -
	viewport.getBoundingClientRect().top +
	viewport.scrollTop;

/**
 * Scrolls so that a row stands where it should, and aims again at each frame:
 * the rows above it change height as they are drawn, which a browser's own
 * smooth scroll doesn't follow.
 */
export function useRowGlide(viewport: HTMLElement | null) {
	const goal = useRef<{ row: HTMLElement; above: number } | null>(null);
	const frame = useRef(0);

	/** The scroll position the chat is on its way to. */
	const heading = useCallback((): number | null => {
		if (!viewport || !goal.current?.row.isConnected) return null;
		const max = viewport.scrollHeight - viewport.clientHeight;
		const to = startOf(goal.current.row, viewport) - goal.current.above;
		return Math.min(max, Math.max(0, to));
	}, [viewport]);

	const stop = useCallback(() => {
		goal.current = null;
		cancelAnimationFrame(frame.current);
	}, []);

	const glide = useCallback(
		(row: HTMLElement, to: number) => {
			if (!viewport) return;
			goal.current = { row, above: startOf(row, viewport) - to };
			cancelAnimationFrame(frame.current);
			const isStill = matchMedia("(prefers-reduced-motion: reduce)").matches;
			let before = performance.now();
			let settled = 0;
			const move = (now: number) => {
				const target = heading();
				if (target === null) return stop();
				const from = viewport.scrollTop;
				const left = target - from;
				// While the user holds a key, the row the user is on still shows.
				const most = viewport.clientHeight / 3;
				const near = Math.sign(left) * Math.min(most, Math.abs(left));
				const rest = near * Math.exp(-Math.max(0, now - before) / EASE_MS);
				before = now;
				// Chromium can round scrollTop, so a smaller step would go nowhere.
				const moved = Math.max(1, Math.abs(target - rest - from));
				if (Math.abs(left) >= 1)
					viewport.scrollTop =
						isStill || Math.abs(rest) < 1
							? target
							: from + Math.sign(left) * moved;
				settled = viewport.scrollTop === from ? settled + 1 : 0;
				if (settled < SETTLE_FRAMES)
					frame.current = requestAnimationFrame(move);
				else goal.current = null;
			};
			frame.current = requestAnimationFrame(move);
		},
		[viewport, heading, stop],
	);

	useEffect(() => {
		if (!viewport) return;
		const events = ["wheel", "touchmove", "pointerdown"] as const;
		for (const type of events)
			viewport.addEventListener(type, stop, { passive: true });
		return () => {
			stop();
			for (const type of events) viewport.removeEventListener(type, stop);
		};
	}, [viewport, stop]);

	return { heading, glide, stop };
}
