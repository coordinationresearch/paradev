import type { FleetAction } from "main/lib/fleet-actions";
import { useState } from "react";
import {
	type FleetActionItems,
	liveItems,
	useFleetActionsStore,
} from "../../../../utils/fleetActions";
import { wordsItem } from "../../../../utils/fleetWords";
import { useOpenAction } from "../../../FleetOpenRow/hooks/useOpenAction";
import { useLeftItems } from "../useLeftItems";
import { useShownAnswer } from "../useShownAnswer";

const NONE: FleetActionItems = [];
const always = () => true;
const nothing = () => {};

/**
 * What the session in this terminal prepared and the user hasn't opened, for its
 * message box while no answer has that: the next item, or the one the user stepped to.
 * An item another session prepared stays in the row, since the box is this one's.
 * One whose terminal is gone, as after a restart, is the row's terminal's.
 * In the chat view these are the cards over the box. There a message stays until
 * it went, also after the user looked at it in the app, and one the user put away is in the row.
 */
export function useOpenInBox({
	next,
	items,
	isShown,
	hasRow,
	isCard,
	hostId,
	terminalId,
}: {
	/** The one the row names. */
	next: FleetAction | null;
	items: FleetActionItems;
	/** This strip draws them. */
	isShown: boolean;
	/** This strip draws the workspace's row. */
	hasRow: boolean;
	isCard: boolean;
	hostId: string | null;
	terminalId: string;
}) {
	/** Opened here, until the launcher's board says so too. */
	const [opened, setOpened] = useState<readonly string[]>([]);
	const left = useLeftItems(hostId, items);
	const putAway = useFleetActionsStore((state) => state.putAway);
	const unopened = liveItems(items).filter(({ isOpened }) => !isOpened);
	const lagging = opened.filter((key) =>
		unopened.some((item) => wordsItem(item) === key),
	);
	// Once it does, the same item prepared again is a new one.
	if (lagging.length < opened.length) setOpened(lagging);
	const live = isShown ? liveItems(items) : NONE;
	const waiting = live.filter((item) => {
		const isLeft = hasRow && left.has(item.id);
		if (item.terminal !== terminalId && !isLeft) return false;
		if (isCard && putAway.has(wordsItem(item))) return false;
		if (isCard && item.hasWords) return true;
		return !item.isOpened && !lagging.includes(wordsItem(item));
	});
	// How the user's yes went comes before what the session prepared since.
	const sent = waiting.filter(({ isGone }) => isGone);
	const nexts = waiting.filter(({ id, isGone }) => !isGone && id === next?.id);
	const first = [...sent, ...nexts];
	const all = [...first, ...waiting.filter((item) => !first.includes(item))];
	const key = all.map(wordsItem).join(" ");
	const shown = useShownAnswer(
		key,
		all.slice(1).map((_, index) => index + 1),
		nothing,
	);
	const item = all[shown.n] ?? null;
	const { isPending, open } = useOpenAction(item, always, {
		isInPeer: isCard && item?.hasWords === true,
	});
	return {
		item,
		all,
		/** Nothing is left for the row to list. */
		hasAll: all.length === live.length,
		/** Which items these are. Another set of them is new to the user. */
		key,
		shown,
		isPending,
		open: async () => {
			// A message only shows its words, so it isn't opened yet.
			if (item && (await open())) {
				setOpened((items) => [...items, wordsItem(item)]);
			}
		},
	};
}
