interface Slot {
	left: number;
	width: number;
}

/** Where a tab dropped at `x` goes: before the first tab whose middle is past it. */
export function insertIndexAt(x: number, slots: readonly Slot[]): number {
	const index = slots.findIndex(({ left, width }) => x < left + width / 2);
	return index === -1 ? slots.length : index;
}

/**
 * The scroll that brings `slot` fully into view, clear of the faded edges, or
 * null when it already is. One wider than the view shows its start.
 */
export function scrollLeftToShow(
	slot: Slot,
	view: { scrollLeft: number; width: number; fade: number },
): number | null {
	const start = slot.left - view.fade;
	const end = slot.left + slot.width + view.fade - view.width;
	if (start < view.scrollLeft) {
		const next = Math.max(0, start);
		return next === view.scrollLeft ? null : next;
	}
	return end > view.scrollLeft ? Math.min(start, end) : null;
}
