/** A page the user hasn't touched for this long gives its place to a newer one. */
export const READING_MS = 30_000;

const touchedAt = new Map<string, number>();

/** The user scrolled, clicked, selected or typed in the workspace's right panel. */
export function noteTouched(workspaceId: string, now = Date.now()): void {
	touchedAt.set(workspaceId, now);
}

export function forgetTouches(workspaceId: string): void {
	touchedAt.delete(workspaceId);
}

/** How long until a jump to another page won't interrupt the user; 0 for now. */
export function msUntilIdle(workspaceId: string, now = Date.now()): number {
	const at = touchedAt.get(workspaceId);
	return at === undefined ? 0 : Math.max(0, at + READING_MS - now);
}

export const isReading = (workspaceId: string, now = Date.now()): boolean =>
	msUntilIdle(workspaceId, now) > 0;
