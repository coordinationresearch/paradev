import type { FleetAction } from "main/lib/fleet-actions";
import { create } from "zustand";

/** A workspace on one Mac. Two Macs can have the same workspace ID. */
export const actionPlace = (hostId: string, workspaceId: string) =>
	`${hostId}|${workspaceId}`;

/** A workspace's items in the order of its record. At least one isn't done. */
export type FleetActionItems = readonly FleetAction[];
type FleetActions = ReadonlyMap<string, FleetActionItems>;

export const liveItems = (items: FleetActionItems) =>
	items.filter((item) => !item.isDone);

/** While ⌃⌥O opens nothing, the row keeps the item that it named before. */
function keepNamed(
	items: FleetActionItems,
	before: FleetActionItems | undefined,
): FleetActionItems {
	const named = before && nextAction(before)?.id;
	return items.map((item) =>
		item.isKeyless ? { ...item, isNext: item.id === named || undefined } : item,
	);
}

/** The prepared actions, and the lists of them that are open, by their places. */
export const useFleetActionsStore = create<{
	actions: FleetActions;
	setActions: (actions: FleetActionItems) => void;
	openLists: ReadonlySet<string>;
	setListOpen: (place: string, isOpen: boolean) => void;
}>((set) => ({
	actions: new Map(),
	setActions: (all) =>
		set(({ actions: before, openLists }) => {
			const actions = new Map(
				[
					...Map.groupBy(all, (action) =>
						actionPlace(action.hostId, action.workspaceId),
					),
				]
					.filter(([, items]) => liveItems(items).length > 0)
					.map(
						([place, items]) =>
							[place, keepNamed(items, before.get(place))] as const,
					),
			);
			const isList = (place: string) =>
				liveItems(actions.get(place) ?? []).length > 1;
			return { actions, openLists: new Set([...openLists].filter(isList)) };
		}),
	openLists: new Set(),
	setListOpen: (place, isOpen) =>
		set(({ openLists }) => {
			const changed = new Set(openLists);
			if (isOpen) changed.add(place);
			else changed.delete(place);
			return { openLists: changed };
		}),
}));

/** Each Mac's items for a workspace ID. With more than one, ⌃⌥O opens nothing. */
export const onEachHost = (actions: FleetActions, workspaceId: string) =>
	[...actions.values()].filter(
		([action]) => action?.workspaceId === workspaceId,
	);

/** Whether ⌃⌥O opens the item that the row names. */
export const hasOpenKey = (actions: FleetActions, [item]: FleetActionItems) =>
	item !== undefined &&
	!item.isKeyless &&
	onEachHost(actions, item.workspaceId).length === 1;

/** What was prepared in a workspace. While its Mac isn't known, only one Mac may have any. */
export function preparedIn(
	actions: FleetActions,
	hostId: string | null,
	workspaceId: string,
): FleetActionItems | undefined {
	if (hostId !== null) return actions.get(actionPlace(hostId, workspaceId));
	const found = onEachHost(actions, workspaceId);
	return found.length === 1 ? found[0] : undefined;
}

/** The item the row names: the launcher's next one, or else the first live one. */
export function nextAction(items: FleetActionItems): FleetAction | undefined {
	const live = liveItems(items);
	return live.find((item) => item.isNext) ?? live[0];
}
