/**
 * Fleet: when someone last used this window. The host sizes a terminal to the
 * window last used, so an idle window on another Mac can't shrink it.
 *
 * Only a person's own input counts. Mounting a pane doesn't: an app that
 * restarts on an unattended Mac reopens its last workspace by itself. Neither
 * does anything in a test copy, whose clicks come from a script.
 */

/** Names this window to the host, so its own panes share one size. */
export const WINDOW_VIEWER_ID = crypto.randomUUID();

/** Whether a script drives this window: a test copy of the app. */
export function isScriptedWindow(): boolean {
	return typeof window !== "undefined" && window.App?.ignoreWindowUse === true;
}

let lastUseAt: number | null = null;
const listeners = new Set<() => void>();

export function noteWindowUse(now = Date.now()): void {
	if (isScriptedWindow()) return;
	lastUseAt = now;
	for (const listener of listeners) listener();
}

/** How long ago someone used this window, in ms. Null when nobody has yet. */
export function windowUsedAgo(now = Date.now()): number | null {
	return lastUseAt === null ? null : Math.max(0, now - lastUseAt);
}

export function onWindowUse(listener: () => void): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

export function __resetWindowUseForTesting(): void {
	lastUseAt = null;
}

function listenToWindow() {
	if (typeof window === "undefined" || !window.addEventListener) return;
	const onInput = (event: Event) => {
		if (event.isTrusted) noteWindowUse();
	};
	for (const type of ["keydown", "pointerdown", "wheel"]) {
		window.addEventListener(type, onInput, { capture: true, passive: true });
	}
	// The first focus is the app launching. One after a blur is someone coming
	// back to this window, such as from the launcher.
	let blurred = false;
	window.addEventListener("blur", () => {
		blurred = true;
	});
	window.addEventListener("focus", () => {
		if (blurred) noteWindowUse();
	});
}

// At load, not at the first subscriber: the click that opens a window's first
// terminal comes before that terminal exists.
listenToWindow();
