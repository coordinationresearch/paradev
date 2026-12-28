import type { FleetAction } from "main/lib/fleet-actions";
import { actionPlace, type FleetActionItems, liveItems } from "../fleetActions";

/** Another string each time a part of the Open row comes, goes or moves, for `useAim`. */
export function drawnRow(
	action: FleetAction | null,
	{
		items,
		hasKey,
		isOpen,
	}: { items: FleetActionItems; hasKey: boolean; isOpen: boolean },
): string {
	if (!action) return "";
	const place = actionPlace(action.hostId, action.workspaceId);
	const hasList = liveItems(items).length > 1;
	const lines = isOpen ? items.map(({ id }) => id) : [];
	return [place, action.id, hasList, hasKey, ...lines].join("\n");
}
