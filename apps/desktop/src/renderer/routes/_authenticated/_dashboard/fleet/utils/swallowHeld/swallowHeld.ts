import type { MouseEvent, KeyboardEvent as ReactKeyboardEvent } from "react";

export function swallow(event: KeyboardEvent): void {
	event.preventDefault();
	event.stopPropagation();
}

/**
 * Keeps the rest of a key the user is holding from every terminal and field,
 * wherever the focus goes, until the user lets go.
 */
export function swallowHeld({ key, code }: KeyboardEvent): void {
	const stop = () => {
		window.removeEventListener("keydown", onKey, true);
		window.removeEventListener("keyup", onKey, true);
	};
	const onKey = (event: KeyboardEvent) => {
		// Letting go of ⌥ first changes what the same key types.
		if (code ? event.code !== code : event.key !== key) return;
		if (event.type === "keyup" || !event.repeat) stop();
		// A new press means its release was missed, and isn't ours.
		if (event.type === "keyup" || event.repeat) swallow(event);
	};
	window.addEventListener("keydown", onKey, true);
	window.addEventListener("keyup", onKey, true);
}

/** For a button here: the terminal keeps the focus, and gets nothing of a Return held on it. */
export const keepsFocus = {
	onMouseDown: (event: MouseEvent) => event.preventDefault(),
	onKeyDown: (event: ReactKeyboardEvent) => {
		if (event.key === "Enter" && !event.repeat) swallowHeld(event.nativeEvent);
	},
};
