import { SLOT_COUNT, type Slots } from "../assignSlots";

/** For each slot, the slot its next session comes from, or -1 for none. */
export type Order = readonly number[];

const SLOTS = Array.from({ length: SLOT_COUNT }, (_, slot) => slot);

export const reorder = <T>(from: readonly (T | null)[], order: Order) =>
	order.map((source) => from[source] ?? null);

/**
 * A session goes and the ones after it move up. Pinned cards stay where they
 * are, and a pinned session in the big spot goes behind the cards instead of
 * off the grid. `asks` says which cards wait on the user: the first of those takes
 * the big spot.
 */
export function leaveOrder(
	slot: number,
	pinned: Slots,
	asks: readonly boolean[] = [],
): Order {
	const isPinned = (pinned[slot] ?? null) !== null;
	if (slot > 0 && isPinned) return SLOTS;
	const after = SLOTS.filter(
		(other) => other > slot && (pinned[other] ?? null) === null,
	);
	const sources =
		slot === 0
			? after.toSorted((a, b) => Number(asks[b] ?? 0) - Number(asks[a] ?? 0))
			: after;
	const targets = [slot, ...after];
	return SLOTS.map((target) => {
		const index = targets.indexOf(target);
		if (index === -1) return target;
		return sources[index] ?? (isPinned ? slot : -1);
	});
}

/** Makes room at a slot: what's there and after it moves down, and the last one goes. */
export function insertOrder(slot: number, pinned: Slots): Order {
	const targets = SLOTS.filter(
		(other) =>
			other === slot || (other > slot && (pinned[other] ?? null) === null),
	);
	return SLOTS.map((target) => {
		const index = targets.indexOf(target);
		return index === -1 ? target : (targets[index - 1] ?? -1);
	});
}

export const swapOrder = (a: number, b: number): Order =>
	SLOTS.map((slot) => (slot === a ? b : slot === b ? a : slot));
