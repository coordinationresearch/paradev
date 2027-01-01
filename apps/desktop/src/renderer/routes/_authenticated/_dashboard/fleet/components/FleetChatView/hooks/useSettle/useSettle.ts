import { type RefObject, useLayoutEffect, useRef } from "react";
import { reducesMotion } from "../../../../utils/rowSlide";
import { rowsIn } from "../useThreadSlide";

const RISE_PX = 6;
const STEP_MS = 30;
const MOST_STEPS = 10;
const LASTS_MS = 220;
/** More than fit in a window. */
const MOST_ROWS = 40;

/** A chat the user waited for comes in from its newest message up, as the app's chats do. */
export function useSettle(
	rootRef: RefObject<HTMLElement | null>,
	isWaitedFor: boolean,
) {
	const settles = useRef(isWaitedFor);
	useLayoutEffect(() => {
		const content = rootRef.current?.querySelector("[role='log']");
		if (!settles.current || !content || reducesMotion()) return;
		const animations = new Map<HTMLElement, Animation>();
		const settle = () => {
			const newestFirst = rowsIn(content).slice(-MOST_ROWS).reverse();
			for (const [turn, row] of newestFirst.entries()) {
				if (animations.has(row)) continue;
				const animation = row.animate(
					// To its own look: a row that shows only under the pointer stays hidden.
					[{ offset: 0, opacity: 0, transform: `translateY(${RISE_PX}px)` }],
					{
						duration: LASTS_MS,
						delay: Math.min(turn, MOST_STEPS) * STEP_MS,
						easing: "cubic-bezier(0.45, 0, 0.55, 1)",
						fill: "backwards",
					},
				);
				animations.set(row, animation);
			}
		};
		settle();
		// The chat draws more rows once it has measured its room, before the first frame.
		const frame = requestAnimationFrame(settle);
		return () => {
			cancelAnimationFrame(frame);
			for (const animation of animations.values()) animation.cancel();
		};
	}, [rootRef]);
}
