import {
	actionPlace,
	type FleetActionItems,
	hasOpenKey,
	onEachHost,
	useFleetActionsStore,
} from "../../utils/fleetActions";
import type { WordsView } from "../../utils/fleetWords";

const NONE: FleetActionItems = [];

export interface OpenList {
	items: FleetActionItems;
	/** Whether ⌃⌥O opens the item that the row names. */
	hasKey: boolean;
	/** Whether ⌃⌥O opens the item whose words show, and so not the row's. */
	hasWordsKey: boolean;
	/** Never while words show. The list comes back after them. */
	isOpen: boolean;
	/** What one of the items would send, while the user is asked about it here. Not the words only a card holds. */
	words: WordsView | null;
	setOpen: (isOpen: boolean) => void;
}

/** What a workspace has to open, and whether its list or an item's words are open. */
export function useOpenList(place: string | null): OpenList {
	const items = useFleetActionsStore(({ actions }) =>
		place === null ? NONE : (actions.get(place) ?? NONE),
	);
	const hasKey = useFleetActionsStore(({ actions }) =>
		hasOpenKey(actions, items),
	);
	const words = useFleetActionsStore(({ words }) =>
		words &&
		!words.isHeld &&
		place === actionPlace(words.hostId, words.workspaceId)
			? words
			: null,
	);
	const hasWordsKey = useFleetActionsStore(
		({ actions }) =>
			words !== null && onEachHost(actions, words.workspaceId).length === 1,
	);
	const isOpen = useFleetActionsStore(
		({ openLists }) => words === null && place !== null && openLists.has(place),
	);
	const setOpen = (isOpen: boolean) => {
		if (place !== null) {
			useFleetActionsStore.getState().setListOpen(place, isOpen);
		}
	};
	return { items, hasKey, hasWordsKey, isOpen, words, setOpen };
}
