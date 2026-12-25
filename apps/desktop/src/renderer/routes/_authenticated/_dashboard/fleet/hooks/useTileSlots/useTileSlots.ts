import { useCallback, useEffect, useRef, useState } from "react";
import { assignSlots, EMPTY_SLOTS, type Slots } from "../../utils/assignSlots";
import type { QueueItem } from "../../utils/queue";
import { type Holds, trackHolds } from "../../utils/trackHolds";

/** Outlives the screen, so leaving the grid and coming back shows the same four. */
const remembered: { slots: Slots; skipped: Map<string, string> } = {
	slots: EMPTY_SLOTS,
	skipped: new Map(),
};

export function focusedWorkspaceId(): string | null {
	const tile = document.activeElement?.closest<HTMLElement>(
		"[data-fleet-workspace]",
	);
	return tile?.dataset.fleetWorkspace ?? null;
}

export function useTileSlots({
	ranked,
	items,
	now,
}: {
	ranked: QueueItem[] | null;
	items: ReadonlyMap<string, QueueItem>;
	now: number;
}): { slots: Slots; skip: (workspaceId: string) => void } {
	const [slots, setSlots] = useState(remembered.slots);
	const holds = useRef<Holds>(new Map());

	const assign = useCallback(
		(from: Slots, releasedId?: string) => {
			if (!ranked) return;
			const tracked = trackHolds({
				holds: holds.current,
				shown: from.filter((id) => id !== null),
				items,
				focusedId: focusedWorkspaceId(),
				now,
			});
			holds.current = tracked.holds;
			if (releasedId) tracked.held.delete(releasedId);
			remembered.slots = assignSlots({
				slots: from,
				ranked,
				held: tracked.held,
				skipped: remembered.skipped,
			});
			setSlots(remembered.slots);
		},
		[ranked, items, now],
	);

	useEffect(() => assign(remembered.slots), [assign]);

	const skip = useCallback(
		(workspaceId: string) => {
			const stage = items.get(workspaceId)?.stage;
			if (stage) remembered.skipped.set(workspaceId, stage);
			assign(
				remembered.slots.map((id) => (id === workspaceId ? null : id)),
				workspaceId,
			);
		},
		[assign, items],
	);

	return { slots, skip };
}
