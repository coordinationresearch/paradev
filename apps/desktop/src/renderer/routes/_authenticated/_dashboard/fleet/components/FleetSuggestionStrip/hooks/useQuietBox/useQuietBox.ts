import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import { isPassedOn } from "../../../../utils/passedReturn";

/** A Return alone, pressed anew. */
const isPlainReturn = (event: KeyboardEvent) =>
	event.key === "Enter" &&
	!event.repeat &&
	!event.isComposing &&
	!(event.altKey || event.ctrlKey || event.metaKey || event.shiftKey);

/**
 * Since when the user has done nothing in the message box but come to it, so that a
 * Return there can only be for the card. `card` names what Return would do, and
 * a change of that counts too. It is null while Return isn't the card's.
 */
export function useQuietBox(
	field: HTMLElement | null,
	card: string | null,
): RefObject<number> {
	const since = useRef(Number.POSITIVE_INFINITY);
	// biome-ignore lint/correctness/useExhaustiveDependencies: each change starts it anew.
	useLayoutEffect(() => {
		since.current = performance.now();
	}, [field, card]);
	useEffect(() => {
		if (!field) return;
		const start = () => {
			since.current = performance.now();
		};
		const onKeyDown = (event: KeyboardEvent) => {
			if (!isPlainReturn(event) && !isPassedOn(event)) start();
		};
		const events = ["focusin", "input", "paste", "compositionend"];
		for (const name of events) field.addEventListener(name, start, true);
		field.addEventListener("keydown", onKeyDown, true);
		window.addEventListener("focus", start);
		// A click elsewhere can leave the keyboard here.
		window.addEventListener("pointerdown", start, true);
		return () => {
			for (const name of events) field.removeEventListener(name, start, true);
			field.removeEventListener("keydown", onKeyDown, true);
			window.removeEventListener("focus", start);
			window.removeEventListener("pointerdown", start, true);
		};
	}, [field]);
	return since;
}
