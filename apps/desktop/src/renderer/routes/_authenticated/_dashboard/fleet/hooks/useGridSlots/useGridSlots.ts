import { useEffect } from "react";
import type { Slots } from "../../utils/assignSlots";
import { useGridPinsStore } from "../../utils/gridPins";
import { useGridSlotsStore } from "../../utils/gridSlots";
import type { QueueItem } from "../../utils/queue";
import { focusedTileId } from "../../utils/tileFocus";
import { useIsDrafting } from "../useIsDrafting";

/** Keeps the grid's sessions in step with the queue, and says who sits where. */
export function useGridSlots({
	ranked,
	items,
	now,
}: {
	ranked: QueueItem[] | null;
	items: ReadonlyMap<string, QueueItem>;
	now: number;
}): Slots {
	const slots = useGridSlotsStore((state) => state.slots);
	const away = useGridSlotsStore((state) => state.away);
	const pins = useGridPinsStore((state) => state.pins);
	const isTyping = useIsDrafting(slots[0] ?? null);

	// biome-ignore lint/correctness/useExhaustiveDependencies: a move, a pin or an answer leaves a place to fill.
	useEffect(() => {
		if (!ranked) return;
		useGridSlotsStore.getState().sync({
			ranked,
			items,
			focusedId: focusedTileId(),
			isTyping,
			now,
		});
	}, [ranked, items, now, isTyping, slots, away, pins]);

	return slots;
}
