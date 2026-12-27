import { type RefObject, useEffect, useEffectEvent } from "react";

/** What a keydown's `keyCode` is while an input method has the key. */
const INPUT_METHOD = 229;

function isTakeChord(event: KeyboardEvent): boolean {
	return (
		event.altKey &&
		!event.shiftKey &&
		!event.ctrlKey &&
		!event.metaKey &&
		!event.isComposing &&
		event.keyCode !== INPUT_METHOD
	);
}

function swallow(event: KeyboardEvent): void {
	event.preventDefault();
	event.stopPropagation();
}

/**
 * Keeps the rest of a Return the user is holding from every terminal, wherever the
 * focus goes, until the user lets go.
 */
function swallowHeldReturn(): void {
	const stop = () => {
		window.removeEventListener("keydown", onKey, true);
		window.removeEventListener("keyup", onKey, true);
	};
	const onKey = (event: KeyboardEvent) => {
		if (event.key !== "Enter") return;
		if (event.type === "keyup" || !event.repeat) stop();
		// A new press means its release was missed, and isn't ours.
		if (event.type === "keyup" || event.repeat) swallow(event);
	};
	window.addEventListener("keydown", onKey, true);
	window.addEventListener("keyup", onKey, true);
}

/**
 * ⌥↩ typed in the terminal under `surfaceRef`, before the terminal sees it.
 * `onTake` says whether it used the key. Then no terminal gets any of that
 * press, its repeats or its release; otherwise it gets the key unchanged.
 */
export function useTakeKey(
	surfaceRef: RefObject<HTMLElement | null>,
	onTake: () => boolean,
): void {
	const take = useEffectEvent(onTake);
	useEffect(() => {
		const surface = surfaceRef.current;
		if (!surface) return;
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key !== "Enter" || event.repeat) return;
			if (!isTakeChord(event) || !take()) return;
			swallow(event);
			swallowHeldReturn();
		};
		surface.addEventListener("keydown", onKeyDown, true);
		return () => surface.removeEventListener("keydown", onKeyDown, true);
	}, [surfaceRef]);
}
