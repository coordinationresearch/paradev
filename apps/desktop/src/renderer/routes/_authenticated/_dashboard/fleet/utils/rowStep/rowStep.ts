import {
	COPY_SECTIONS,
	type CopySection,
	type RowPlace,
	type RowSection,
} from "../rowPlaces";
import type { StepSpot } from "../stepSpot";

interface SidebarRow {
	section: RowSection;
	id: string;
}

/**
 * The row ⌘↑ (-1) or ⌘↓ (1) opens: the nearest one on screen that way,
 * wrapping at the ends and skipping closed folders and the rows behind "Show
 * N more". `copies` are
 * the rows Priority, Recent and Queue have on screen, above `lanes`, every own
 * row in order. The step starts at `spot`, where the blue line is, once the row
 * the user was on has moved away or left. Else it starts at `from`, the copy the user is on,
 * or with none at the session's own row, even one that isn't on screen, and
 * from a session not listed at the near end. `canOpen` refuses the rows off
 * screen and those being deleted, which still count for a place. Null when it
 * refuses every other session.
 */
export function pickRowStep(
	copies: Readonly<Record<CopySection, readonly string[]>>,
	lanes: readonly string[],
	currentId: string,
	from: Pick<RowPlace, "section"> | null,
	spot: StepSpot | null,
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
	const find = (section: RowSection, id: string) =>
		rows.findIndex((row) => row.section === section && row.id === id);

	let start = from ? find(from.section, currentId) : -1;
	if (start === -1) start = find("lanes", currentId);
	if (start === -1 && direction === -1) start = count;
	const edge = spot ? find(spot.section, spot.id) : -1;
	if (spot && edge !== -1) {
		const gap = spot.edge === "bottom" ? edge + 1 : edge;
		start = direction === 1 ? gap - 1 : gap;
	}

	for (let step = 1; step <= count; step++) {
		const row = rows[
			(start + direction * step + count * 2) % count
		] as SidebarRow;
		if (row.id !== currentId && canOpen(row)) return row;
	}
	return null;
}
