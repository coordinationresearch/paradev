import { type RefObject, useLayoutEffect, useState } from "react";

/** A second line of words is a whole line more. Mixed fonts can make one line a pixel taller. */
const isOneLine = (box: HTMLElement | null) =>
	box !== null &&
	box.scrollHeight < box.clientHeight * 1.5 &&
	box.scrollWidth <= box.clientWidth;

/**
 * Whether all that `ref`'s box holds is in view on its one line. False until it
 * is measured. `isFitting` measures again, since a press may come before a new
 * size is drawn.
 */
export function useFitsLine(
	ref: RefObject<HTMLElement | null>,
	isOn: boolean,
): { fits: boolean; isFitting: () => boolean } {
	const [fits, setFits] = useState(false);
	const isFitting = () => isOneLine(ref.current);
	// After each render, since anything beside the words takes room from them.
	useLayoutEffect(() => setFits(isOn && isOneLine(ref.current)));
	useLayoutEffect(() => {
		const box = ref.current;
		if (!isOn || !box) return;
		const sizes = new ResizeObserver(() => setFits(isOneLine(box)));
		for (const part of [box, ...box.children]) sizes.observe(part);
		return () => sizes.disconnect();
	}, [isOn, ref]);
	return { fits: isOn && fits, isFitting };
}
