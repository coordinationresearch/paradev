import { useEffect, useState } from "react";
import type { Slots } from "../../utils/assignSlots";
import { pinnedSlots, useGridPinsStore } from "../../utils/gridPins";
import { nextUp } from "../../utils/gridSlots";
import type { QueueItem } from "../../utils/queue";

/** The session that just came in moves and connects first. */
const LOADS_AFTER_MS = 700;

/**
 * The cards' sessions that are loaded behind the big one, the next one first.
 * Another Mac's chat takes seconds to connect, and the user reads for longer than that.
 * The session that left last stays loaded, so ⌘Z brings it back as it was.
 */
export function useLoadedBehind(
	slots: Slots,
	items: ReadonlyMap<string, QueueItem>,
	leftId: string | null,
): string[] {
	const pins = useGridPinsStore((state) => state.pins);
	const [main = null, ...cards] = slots;
	const [loaded, setLoaded] = useState<ReadonlySet<string>>(new Set());

	const missing =
		[nextUp(slots, pinnedSlots(pins), items), ...cards].find(
			(id) => id !== null && !loaded.has(id),
		) ?? null;
	useEffect(() => {
		const load = (id: string | null) =>
			id !== null &&
			setLoaded(
				(before) =>
					new Set(
						[...before, id].filter(
							(one) => slots.includes(one) || one === leftId,
						),
					),
			);
		load(main);
		const timer = setTimeout(() => load(missing), LOADS_AFTER_MS);
		return () => clearTimeout(timer);
	}, [slots, main, missing, leftId]);

	return [...new Set([...cards, leftId])].filter(
		(id): id is string => id !== null && id !== main && loaded.has(id),
	);
}
