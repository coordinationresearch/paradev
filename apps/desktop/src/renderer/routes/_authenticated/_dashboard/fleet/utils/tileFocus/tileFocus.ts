const MAX_FRAMES = 30;

let pendingFrame: number | null = null;

const tileOf = (workspaceId: string) =>
	document.querySelector<HTMLElement>(
		// A session loading behind the big one has a card too, and that has the keys.
		`[data-fleet-workspace="${CSS.escape(workspaceId)}"]:not([inert] *)`,
	);

export function focusedTileId(): string | null {
	const tile = document.activeElement?.closest<HTMLElement>(
		"[data-fleet-workspace]",
	);
	return tile?.dataset.fleetWorkspace ?? null;
}

/**
 * Puts the cursor where the user types: the big session's terminal, or a card's reply
 * box. The big session is first in the document, so it wins over a card of its
 * own that's still leaving. Gives up once the user has clicked somewhere else.
 */
export function focusTile(workspaceId: string): void {
	if (pendingFrame !== null) cancelAnimationFrame(pendingFrame);
	let frames = 0;
	const from = document.activeElement;
	const attempt = () => {
		pendingFrame = null;
		const { activeElement, body } = document;
		if (activeElement !== from && activeElement !== body) return;
		const tile = tileOf(workspaceId);
		const input = tile?.querySelector<HTMLElement>(
			":is(.xterm-helper-textarea, [data-fleet-card-reply]):not([inert] *)",
		);
		if (input) {
			input.focus({ preventScroll: true });
			return;
		}
		if (++frames < MAX_FRAMES) pendingFrame = requestAnimationFrame(attempt);
		else focusTileFrame(workspaceId);
	};
	// A card the user brings up still stands in its old place until the next frame.
	pendingFrame = requestAnimationFrame(attempt);
}

/**
 * Focuses the tile itself. A website is a native view, so a click in it leaves
 * the window's own focus where it was, and the grid would act on that tile.
 */
export function focusTileFrame(workspaceId: string): void {
	tileOf(workspaceId)?.focus({ preventScroll: true });
}
