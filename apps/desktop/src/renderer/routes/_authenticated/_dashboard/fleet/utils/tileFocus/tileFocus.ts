const MAX_FRAMES = 30;

let pendingFrame: number | null = null;

const tileOf = (workspaceId: string) =>
	document.querySelector<HTMLElement>(
		`[data-fleet-workspace="${CSS.escape(workspaceId)}"]`,
	);

export function focusedTileId(): string | null {
	const tile = document.activeElement?.closest<HTMLElement>(
		"[data-fleet-workspace]",
	);
	return tile?.dataset.fleetWorkspace ?? null;
}

/**
 * Puts the cursor where the user types in a tile: the reply box under a page or
 * website, else the terminal. Waits for `viewKey` when the tile is turning to it,
 * and gives up once the user has clicked somewhere else.
 */
export function focusTile(workspaceId: string, viewKey?: string): void {
	if (pendingFrame !== null) cancelAnimationFrame(pendingFrame);
	let frames = 0;
	const from = document.activeElement;
	const attempt = () => {
		pendingFrame = null;
		const { activeElement, body } = document;
		if (activeElement !== from && activeElement !== body) return;
		const tile = tileOf(workspaceId);
		if (tile && (!viewKey || tile.dataset.fleetView === viewKey)) {
			const input = tile.querySelector<HTMLElement>(
				":is([data-fleet-reply]:not(:disabled), .xterm-helper-textarea):not([inert] *)",
			);
			if (input) {
				input.focus({ preventScroll: true });
				return;
			}
		}
		if (++frames < MAX_FRAMES) pendingFrame = requestAnimationFrame(attempt);
		else focusTileFrame(workspaceId);
	};
	attempt();
}

/**
 * Focuses the tile itself. A website is a native view, so a click in it leaves
 * the window's own focus where it was, and the grid would act on that tile.
 */
export function focusTileFrame(workspaceId: string): void {
	tileOf(workspaceId)?.focus({ preventScroll: true });
}
