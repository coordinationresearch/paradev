import {
	COPY_SECTIONS,
	type CopySection,
	type RowPlace,
	type RowSection,
} from "../rowPlaces";

interface SidebarRow {
	section: RowSection;
	id: string;
}

/**
 * The row ⌘↑ (-1) or ⌘↓ (1) opens: the nearest one on screen that way,
 * wrapping at the ends and skipping closed folders and the rows behind "Show
 * N more". `copies` are
 * the rows Priority, Recent and Queue have on screen, above `lanes`, every own
 * row in order. The step starts at `from`, the copy the user is on. When that copy
 * has left its section, as one in Queue does once the user answers it, the row that
 * took its place is next. With no `from` it starts at the session's own row,
 * even one that isn't on screen, and from a session not listed at the near
 * end. `canOpen` refuses the rows off screen and those being deleted, which
 * still count for a place. Null when it refuses every other session.
 */
export function pickRowStep(
	copies: Readonly<Record<CopySection, readonly string[]>>,
	lanes: readonly string[],
	currentId: string,
	from: RowPlace | null,
	direction: 1 | -1,
	canOpen: (row: SidebarRow) => boolean,
): SidebarRow | null {
	const rows: SidebarRow[] = [
		...COPY_SECTIONS.flatMap((section) =>
			copies[section].map((id) => ({ section, id })),
		),
		...lanes.map((id) => ({ section: "lanes" as const, id })),
	];
	const count = rows.length;
	const find = (section: RowSection) =>
		rows.findIndex((row) => row.section === section && row.id === currentId);

	const place = from ? find(from.section) : -1;
	let start: number | null = place === -1 ? null : place;
	if (start === null && from && from.section !== "lanes" && from.index >= 0) {
		const above = COPY_SECTIONS.slice(0, COPY_SECTIONS.indexOf(from.section));
		const top = above.reduce((sum, name) => sum + copies[name].length, 0);
		const gap = top + Math.min(from.index, copies[from.section].length);
		start = direction === 1 ? gap - 1 : gap;
	}
	if (start === null) {
		const own = find("lanes");
		start = own === -1 && direction === -1 ? count : own;
	}

	for (let step = 1; step <= count; step++) {
		const row = rows[
			(start + direction * step + count * 2) % count
		] as SidebarRow;
		if (row.id !== currentId && canOpen(row)) return row;
	}
	return null;
}
