import {
	type FleetActionItems,
	hasOpenKey,
	useFleetActionsStore,
} from "../../utils/fleetActions";

const NONE: FleetActionItems = [];

export interface OpenList {
	items: FleetActionItems;
	/** Whether ⌃⌥O opens the item that the row names. */
	hasKey: boolean;
	isOpen: boolean;
	setOpen: (isOpen: boolean) => void;
}

/** What a workspace has to open, and whether its list is open. */
export function useOpenList(place: string | null): OpenList {
	const items = useFleetActionsStore(({ actions }) =>
		place === null ? NONE : (actions.get(place) ?? NONE),
	);
	const hasKey = useFleetActionsStore(({ actions }) =>
		hasOpenKey(actions, items),
	);
	const isOpen = useFleetActionsStore(
		({ openLists }) => place !== null && openLists.has(place),
	);
	const setOpen = (isOpen: boolean) => {
		if (place !== null) {
			useFleetActionsStore.getState().setListOpen(place, isOpen);
		}
	};
	return { items, hasKey, isOpen, setOpen };
}
