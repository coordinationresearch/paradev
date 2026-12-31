/** The sidebar draws the write's last change, or takes it back, within this. */
const DRAWN_MS = 500;

const writes = new Map<string, number>();

/** The user files this session himself, by a drag or a menu, and `written` settles once its host answers. */
export function duringHandMove(
	workspaceId: string,
	written: Promise<unknown>,
	drawnMs = DRAWN_MS,
): void {
	writes.set(workspaceId, (writes.get(workspaceId) ?? 0) + 1);
	const end = () =>
		setTimeout(() => {
			const left = (writes.get(workspaceId) ?? 1) - 1;
			if (left > 0) writes.set(workspaceId, left);
			else writes.delete(workspaceId);
		}, drawnMs);
	void written.then(end, end);
}

/** A write of a session's folder, which makes it a move of the user's: its row goes at once. */
export function movedByHand<
	T extends { isPersisted: { promise: Promise<unknown> } } | null | undefined,
>(workspaceId: string, write: T): T {
	if (write) duringHandMove(workspaceId, write.isPersisted.promise);
	return write;
}

export function isMovedByHand(workspaceId: string): boolean {
	return writes.has(workspaceId);
}
