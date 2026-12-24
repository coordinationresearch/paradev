/**
 * The workspace ⌘↑ (-1) or ⌘↓ (1) opens: the nearest row on screen that way,
 * wrapping at the ends and skipping closed folders and the rows behind "Show
 * N more". `ids` is
 * every row in order, so a step from a row that isn't on screen starts at its
 * own place. From a workspace not listed, it starts at the near end. Null when
 * no other row is on screen.
 */
export function pickRowStep(
	ids: readonly string[],
	currentId: string,
	direction: 1 | -1,
	isShown: (id: string) => boolean,
): string | null {
	const count = ids.length;
	const at = ids.indexOf(currentId);
	const start = at === -1 && direction === -1 ? count : at;
	for (let step = 1; step <= count; step++) {
		const id = ids[(start + direction * step + count * 2) % count] as string;
		if (id !== currentId && isShown(id)) return id;
	}
	return null;
}
