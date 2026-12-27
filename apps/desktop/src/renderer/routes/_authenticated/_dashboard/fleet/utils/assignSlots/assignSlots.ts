import type { QueueItem } from "../queue";

export const SLOT_COUNT = 4;
/** Workspace ids by position; a workspace never moves between slots. */
export type Slots = readonly (string | null)[];
export const EMPTY_SLOTS: Slots = Array.from(
	{ length: SLOT_COUNT },
	() => null,
);

/**
 * Fills empty slots from the queue, then lets a workspace that needs the user more
 * take the slot that needs the user least. Order inside a level never moves a tile:
 * waits and scores change all the time, and the terminal the user reads shouldn't.
 */
export function assignSlots({
	slots,
	ranked,
	held,
	skipped,
	pinned = EMPTY_SLOTS,
}: {
	slots: Slots;
	ranked: readonly QueueItem[];
	held: ReadonlySet<string>;
	/** Workspace id to the stage it was skipped in. */
	skipped: ReadonlyMap<string, string>;
	/** The session the user pinned to each slot. It takes the slot and never gives it up. */
	pinned?: Slots;
}): Slots {
	const position = new Map(ranked.map((item, index) => [item.id, index]));
	const next = slots.map((id, slot) => {
		const pin = pinned[slot] ?? null;
		if (pin !== null || id === null || pinned.includes(id)) return pin;
		return position.has(id) || held.has(id) ? id : null;
	});
	const waiting = ranked.filter(
		(item) =>
			item.reachable &&
			!next.includes(item.id) &&
			skipped.get(item.id) !== item.stage,
	);

	for (const item of waiting) {
		const empty = next.indexOf(null);
		if (empty !== -1) {
			next[empty] = item.id;
			continue;
		}
		let weakest = -1;
		let weakestRank = -1;
		for (const [slot, id] of next.entries()) {
			if (id === null || held.has(id) || pinned.includes(id)) continue;
			const shown = ranked[position.get(id) ?? -1];
			const rank = shown?.reachable
				? (position.get(id) ?? Number.POSITIVE_INFINITY)
				: Number.POSITIVE_INFINITY;
			if (rank > weakestRank) {
				weakest = slot;
				weakestRank = rank;
			}
		}
		if (weakest === -1) break;
		const shown = ranked[weakestRank];
		if (shown && item.level >= shown.level) break;
		next[weakest] = item.id;
	}

	return next.every((id, slot) => id === slots[slot]) ? slots : next;
}
