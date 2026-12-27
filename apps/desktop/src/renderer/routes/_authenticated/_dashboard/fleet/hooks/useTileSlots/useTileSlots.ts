import { useCallback, useEffect, useRef, useState } from "react";
import { assignSlots, EMPTY_SLOTS, type Slots } from "../../utils/assignSlots";
import { heldSlots, useGridPicksStore } from "../../utils/gridPicks";
import { pinnedSlots, useGridPinsStore } from "../../utils/gridPins";
import type { QueueItem } from "../../utils/queue";
import { focusedTileId } from "../../utils/tileFocus";
import { type Holds, trackHolds } from "../../utils/trackHolds";

/** Outlives the screen, so leaving the grid and coming back shows the same four. */
const remembered: { slots: Slots; skipped: Map<string, string> } = {
	slots: EMPTY_SLOTS,
	skipped: new Map(),
};

export function useTileSlots({
	ranked,
	items,
	now,
}: {
	ranked: QueueItem[] | null;
	items: ReadonlyMap<string, QueueItem>;
	now: number;
}): { slots: Slots; skip: (workspaceId: string) => string | null } {
	const [slots, setSlots] = useState(remembered.slots);
	const holds = useRef<Holds>(new Map());
	const pins = useGridPinsStore((state) => state.pins);
	const picks = useGridPicksStore((state) => state.picks);

	const assign = useCallback(
		(from: Slots, releasedId?: string) => {
			if (!ranked) return;
			const tracked = trackHolds({
				holds: holds.current,
				shown: from.filter((id) => id !== null),
				items,
				focusedId: focusedTileId(),
				now,
			});
			holds.current = tracked.holds;
			if (releasedId) tracked.held.delete(releasedId);
			remembered.slots = assignSlots({
				slots: from,
				ranked,
				held: tracked.held,
				skipped: remembered.skipped,
				pinned: heldSlots(pinnedSlots(pins), picks).map((id) =>
					id === releasedId ? null : id,
				),
			});
			setSlots(remembered.slots);
		},
		[ranked, items, now, pins, picks],
	);

	useEffect(() => assign(remembered.slots), [assign]);

	/** Lets the next session have the tile, and says which one took it. */
	const skip = useCallback(
		(workspaceId: string) => {
			if (pins.some((pin) => pin?.workspaceId === workspaceId)) {
				return workspaceId;
			}
			useGridPicksStore.getState().release(workspaceId);
			const slot = remembered.slots.indexOf(workspaceId);
			const stage = items.get(workspaceId)?.stage;
			if (stage) remembered.skipped.set(workspaceId, stage);
			assign(
				remembered.slots.map((id) => (id === workspaceId ? null : id)),
				workspaceId,
			);
			return remembered.slots[slot] ?? null;
		},
		[assign, items, pins],
	);

	return { slots, skip };
}
