import { asksUser, type QueueItem } from "../queue";

/** The user may still be reading it, or watching the agent pick the user's answer up. */
export const LINGER_MS = 20_000;
/** A Mac that comes back within this keeps its tile. */
export const UNREACHABLE_MS = 60_000;

export interface Hold {
	asked: boolean;
	focusedAt: number | null;
	answeredAt: number | null;
	unreachableAt: number | null;
}
export type Holds = ReadonlyMap<string, Hold>;

/** What each shown workspace was last doing, and which of them must keep their slot. */
export function trackHolds({
	holds,
	shown,
	items,
	focusedId,
	now,
}: {
	holds: Holds;
	shown: readonly string[];
	items: ReadonlyMap<string, QueueItem>;
	focusedId: string | null;
	now: number;
}): { holds: Holds; held: Set<string> } {
	const next = new Map<string, Hold>();
	const held = new Set<string>();
	const within = (at: number | null, ms: number) =>
		at !== null && now - at < ms;

	for (const id of shown) {
		const before = holds.get(id);
		const item = items.get(id);
		const asked = item !== undefined && asksUser(item.stage);
		const hold: Hold = {
			asked,
			focusedAt: id === focusedId ? now : (before?.focusedAt ?? null),
			answeredAt: asked
				? null
				: before?.asked
					? now
					: (before?.answeredAt ?? null),
			unreachableAt:
				item && !item.reachable ? (before?.unreachableAt ?? now) : null,
		};
		next.set(id, hold);
		// A Mac gone for a minute loses the tile even with the cursor in it.
		if (hold.unreachableAt !== null) {
			if (within(hold.unreachableAt, UNREACHABLE_MS)) held.add(id);
		} else if (
			id === focusedId ||
			within(hold.focusedAt, LINGER_MS) ||
			within(hold.answeredAt, LINGER_MS)
		) {
			held.add(id);
		}
	}
	return { holds: next, held };
}
