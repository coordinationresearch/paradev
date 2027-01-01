import type { FleetAction } from "main/lib/fleet-actions";
import { actionPlace, type FleetActionItems, liveItems } from "../fleetActions";
import type { WordsView } from "../fleetWords";

/** Another string each time a part of the Open row comes, goes or moves, for `useAim`. */
export function drawnRow(
	action: FleetAction | null,
	{
		items,
		hasKey,
		isOpen,
		words,
	}: {
		items: FleetActionItems;
		hasKey: boolean;
		isOpen: boolean;
		words: WordsView | null;
	},
): string {
	if (!action) return "";
	const place = actionPlace(action.hostId, action.workspaceId);
	const hasList = liveItems(items).length > 1;
	const lines = isOpen ? items.map(({ id }) => id) : [];
	const shown = words && [words.key, words.state];
	return [place, action.id, hasList, hasKey, shown, ...lines].join("\n");
}
