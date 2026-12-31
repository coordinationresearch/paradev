import type { FleetAction, FleetWords } from "main/lib/fleet-actions";
import { create } from "zustand";
import {
	type ClosedWords,
	canSendWords,
	type FleetSends,
	hasOutcome,
	isClosed,
	keptSends,
	type SendWordsResult,
	type WordsView,
	wordsItem,
	wordsView,
} from "../fleetWords";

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

/** While its words go out or say how that went, a done item stays, so the user sees it before the next one. */
function keepGoing(
	board: FleetActionItems,
	words: WordsView | null,
	before: FleetActions,
): FleetActionItems {
	if (!words || !hasOutcome(words)) return board;
	const isItem = (item: FleetAction) => wordsItem(item) === wordsItem(words);
	if (board.some(isItem)) {
		return board.map((item) =>
			item.isDone && isItem(item)
				? { ...item, isDone: undefined, isGone: true }
				: item,
		);
	}
	const gone = before.get(actionPlace(words.hostId, words.workspaceId));
	const item = gone?.find(isItem);
	return item
		? [{ ...item, isNext: undefined, isGone: true }, ...board]
		: board;
}

interface Told {
	/** The launcher's board and its words file, as they came. */
	board: FleetActionItems;
	file: FleetWords | null;
	/** What the user did with the words in this window. */
	closed: ClosedWords | null;
	sends: FleetSends;
}

interface Drawn {
	actions: FleetActions;
	/** The words over the row of their workspace. */
	words: WordsView | null;
	openLists: ReadonlySet<string>;
}

function draw({ board, file, closed, sends }: Told, before: Drawn): Drawn {
	const view = file && !isClosed(closed, file) ? wordsView(file, sends) : null;
	const actions = new Map(
		[
			...Map.groupBy(keepGoing(board, view, before.actions), (action) =>
				actionPlace(action.hostId, action.workspaceId),
			),
		]
			.filter(([, items]) => liveItems(items).length > 0)
			.map(
				([place, items]) =>
					[place, keepNamed(items, before.actions.get(place))] as const,
			),
	);
	const live = (place: string) => liveItems(actions.get(place) ?? []);
	const item =
		view &&
		live(actionPlace(view.hostId, view.workspaceId)).find(
			({ id }) => id === view.id,
		);
	return {
		actions,
		// The launcher sends nothing for an item that is gone.
		words: item ? (item.isGone ? { ...view, canSend: false } : view) : null,
		openLists: new Set(
			[...before.openLists].filter((place) => live(place).length > 1),
		),
	};
}

type ItemOf = Pick<FleetAction, "hostId" | "workspaceId" | "id">;

interface FleetActionsState extends Told, Drawn {
	setActions: (board: FleetActionItems) => void;
	setListOpen: (place: string, isOpen: boolean) => void;
	setFile: (file: FleetWords | null) => void;
	closeWords: () => void;
	/** The user pressed this item again, so its words may show again. */
	reopenWords: (item: FleetAction) => void;
	/** Whether these words may go now. Then nothing else sends them. */
	startSend: (key: string) => boolean;
	endSend: (key: string, result: SendWordsResult) => void;
	/** The items the launcher is opening now, by `wordsItem`, wherever the user pressed them. */
	opening: ReadonlySet<string>;
	/** Whether this item may be opened now. Then no other press opens it until that ends. */
	startOpen: (item: FleetAction) => boolean;
	endOpen: (item: FleetAction) => void;
	/** The cards the user put away and the ones whose message went, by `wordsItem`. Their items stay in the small row. */
	putAway: ReadonlySet<string>;
	putCardAway: (item: ItemOf) => void;
}

/** The prepared actions, the lists of them that are open, by their places, and the words that one of them would send. */
export const useFleetActionsStore = create<FleetActionsState>((set, get) => {
	const tell = (told: Partial<Told>) =>
		set((state) => ({ ...told, ...draw({ ...state, ...told }, state) }));
	return {
		board: [],
		file: null,
		closed: null,
		sends: new Map(),
		actions: new Map(),
		words: null,
		openLists: new Set(),
		opening: new Set(),
		putAway: new Set(),
		putCardAway: (item) =>
			set(({ putAway }) => ({
				putAway: new Set(putAway).add(wordsItem(item)),
			})),
		startOpen: (item) => {
			const { opening } = get();
			if (opening.has(wordsItem(item))) return false;
			set({ opening: new Set(opening).add(wordsItem(item)) });
			return true;
		},
		endOpen: (item) =>
			set(({ opening }) => {
				const left = new Set(opening);
				left.delete(wordsItem(item));
				return { opening: left };
			}),
		setActions: (board) => {
			tell({ board });
			const left = new Set(board.map(wordsItem));
			set(({ putAway }) => ({ putAway: putAway.intersection(left) }));
		},
		setListOpen: (place, isOpen) =>
			set(({ openLists }) => {
				const changed = new Set(openLists);
				if (isOpen) changed.add(place);
				else changed.delete(place);
				return { openLists: changed };
			}),
		setFile: (file) => {
			const { closed, sends, words } = get();
			tell({
				file,
				closed: file && isClosed(closed, file) ? closed : null,
				sends: keptSends(sends, file),
			});
			const isOver =
				words?.state === "sent" &&
				(file === null || wordsItem(file) !== wordsItem(words));
			if (isOver) get().putCardAway(words);
		},
		closeWords: () => {
			const { file } = get();
			if (!file) return;
			tell({
				closed: {
					item: wordsItem(file),
					at: Math.max(file.at, Date.now() / 1000),
					wasLoading: file.state === "loading",
				},
			});
		},
		reopenWords: (item) => {
			if (get().closed?.item === wordsItem(item)) tell({ closed: null });
			if (!item.hasWords || !get().putAway.has(wordsItem(item))) return;
			const putAway = new Set(get().putAway);
			putAway.delete(wordsItem(item));
			set({ putAway });
		},
		startSend: (key) => {
			const { words, sends } = get();
			if (words?.key !== key || !canSendWords(words)) return false;
			const send = { result: "pending", at: words.at } as const;
			tell({ sends: new Map(sends).set(key, send) });
			return true;
		},
		endSend: (key, result) => {
			const { sends } = get();
			const at = sends.get(key)?.at ?? 0;
			tell({ sends: new Map(sends).set(key, { result, at }) });
		},
	};
});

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
