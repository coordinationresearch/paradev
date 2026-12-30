import { useLayoutEffect, useState } from "react";
import { canSendWords, type WordsView } from "../../../../utils/fleetWords";
import { wholeView } from "../../../../utils/wholeView";
import { showWords } from "../../../../utils/wordsOnScreen";

export interface CardView {
	/** Takes the whole card in front, or null. */
	ref: (card: HTMLElement | null) => void;
	/** All of the message shows. Otherwise it goes from the app. */
	fits: boolean;
}

/** Watches what the user sees of a message's card, for `countsAsYes` and for the card itself. */
export function useCardView(words: WordsView | null): CardView {
	const [card, setCard] = useState<HTMLElement | null>(null);
	const [cut, setCut] = useState<string | null>(null);
	const key = words?.key ?? null;
	const state = words?.state;
	const canSend = words !== null && canSendWords(words);
	// biome-ignore lint/correctness/useExhaustiveDependencies: the user reads the same words anew in another state.
	useLayoutEffect(() => {
		if (!card || key === null || !canSend) return;
		const see = () => {
			const { fits, isClear, at } = wholeView(card);
			setCut(fits ? null : key);
			return fits && isClear && document.hasFocus() ? at : null;
		};
		// Before the first frame, so a button that goes away is never drawn.
		see();
		return showWords(key, see, { isCard: true });
	}, [card, key, state, canSend]);
	return {
		ref: setCard,
		fits: key === null || cut !== key,
	};
}
