import { create } from "zustand";

/** Long enough that ⌘C or ⌘↓ shows nothing. */
const HOLD_MS = 200;

interface CommandHeldState {
	isHeld: boolean;
}

/** Whether ⌘ has been held down by itself for a moment. */
export const useCommandHeldStore = create<CommandHeldState>()(() => ({
	isHeld: false,
}));

let timer: ReturnType<typeof setTimeout> | null = null;

function cancelWait(): void {
	if (timer) clearTimeout(timer);
	timer = null;
}

/** ⌘ went down (true) or up (false), in this page or in one embedded in it. */
export function noteCommand(isDown: boolean, holdMs = HOLD_MS): void {
	cancelWait();
	if (!isDown) {
		useCommandHeldStore.setState({ isHeld: false });
		return;
	}
	timer = setTimeout(() => {
		timer = null;
		useCommandHeldStore.setState({ isHeld: true });
	}, holdMs);
}

/** Follows ⌘ until the returned function is called. */
export function watchCommand(holdMs = HOLD_MS): () => void {
	const release = () => noteCommand(false);
	const onKeyDown = (event: KeyboardEvent) => {
		if (!event.metaKey) release();
		else if (event.key !== "Meta") {
			if (!/^[1-9]$/u.test(event.key)) cancelWait();
		} else if (
			!event.repeat &&
			!event.shiftKey &&
			!event.altKey &&
			!event.ctrlKey
		)
			noteCommand(true, holdMs);
	};
	const onKeyUp = (event: KeyboardEvent) => {
		if (event.key === "Meta") release();
	};
	// A screenshot or an app switch can swallow the key-up.
	const onPointerMove = (event: PointerEvent) => {
		if (!event.metaKey && useCommandHeldStore.getState().isHeld) release();
	};
	window.addEventListener("keydown", onKeyDown, true);
	window.addEventListener("keyup", onKeyUp, true);
	window.addEventListener("pointermove", onPointerMove, true);
	window.addEventListener("blur", release);
	return () => {
		release();
		window.removeEventListener("keydown", onKeyDown, true);
		window.removeEventListener("keyup", onKeyUp, true);
		window.removeEventListener("pointermove", onPointerMove, true);
		window.removeEventListener("blur", release);
	};
}
