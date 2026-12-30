import type { FleetAction } from "main/lib/fleet-actions";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { useFleetActionsStore } from "../../../../utils/fleetActions";
import {
	isGoing,
	type WordsView,
	wordsItem,
} from "../../../../utils/fleetWords";

/** The launcher takes the words away two minutes after the last ask. */
const HOLD_MS = 45_000;
/** Until they come, or come back. The launcher may be starting, or show another item's, and another window's card can take them away as it goes. */
const RETRY_MS = 3_000;
/** The app answers in a second or two. After this the card stops saying that they come. */
const GIVE_UP_MS = 15_000;

/** Whether the user's yes to this item is on its way, as this window draws it. */
function isSending(item: FleetAction) {
	const { words } = useFleetActionsStore.getState();
	return (
		words !== null && wordsItem(words) === wordsItem(item) && isGoing(words)
	);
}

/**
 * Has the launcher show a message's words while its card shows, without a
 * press. It opens and sends nothing. The launcher shows one message at a time
 * and alone decides which: a card only asks, and says when the user just came to it.
 */
export function useHeldWords(
	item: FleetAction | null,
	{
		words,
		isHere,
	}: {
		/** What the launcher shows of this one. */
		words: WordsView | null;
		/** The user is in this pane. */
		isHere: boolean;
	},
): { isComing: boolean; hasNone: boolean } {
	const { mutateAsync } = electronTrpc.window.askFleetLaunch.useMutation();
	const key = item && wordsItem(item);
	/** Names this showing of the card, so its end closes no later one's words. */
	// biome-ignore lint/correctness/useExhaustiveDependencies: each card has its own.
	const visit = useMemo(() => crypto.randomUUID(), [key]);
	const hasWords = words !== null && words.state !== "loading";
	const [told, setTold] = useState<{ key: string; shows: boolean } | null>(
		null,
	);
	const [asked, setAsked] = useState<string | null>(null);
	const [late, setLate] = useState<string | null>(null);
	/** The user came to this card, and the launcher hasn't shown its words since. */
	const isArriving = useRef(false);
	const ask = useEffectEvent(async (isWanted: () => boolean) => {
		// A send has its own end.
		if (!item || !key || isSending(item)) return;
		setAsked(key);
		const take = isArriving.current && isHere && document.hasFocus();
		const { hostId, workspaceId: workspace, id } = item;
		const reply = await mutateAsync({
			...{ op: "open-words", hostId, workspace, id, visit },
			...(take && { take }),
		}).catch(() => null);
		if (!isWanted()) return;
		const shows = reply?.op === "open-words" && reply.words;
		if (shows && take) isArriving.current = false;
		setTold({ key, shows });
	});
	useEffect(() => {
		if (key === null) return;
		let isOver = false;
		const arrive = () => {
			isArriving.current = isHere;
			void ask(() => !isOver);
		};
		arrive();
		window.addEventListener("focus", arrive);
		return () => {
			isOver = true;
			window.removeEventListener("focus", arrive);
		};
	}, [key, isHere]);
	useEffect(() => {
		if (key === null) return;
		let isOver = false;
		const timer = setInterval(
			() => void ask(() => !isOver),
			hasWords ? HOLD_MS : RETRY_MS,
		);
		return () => {
			isOver = true;
			clearInterval(timer);
		};
	}, [key, hasWords]);
	// biome-ignore lint/correctness/useExhaustiveDependencies: it waits anew where the user comes to.
	useEffect(() => {
		if (key === null || hasWords) return;
		const timer = setTimeout(() => setLate(key), GIVE_UP_MS);
		return () => {
			clearTimeout(timer);
			setLate(null);
		};
	}, [key, hasWords, isHere]);
	const leave = useEffectEvent((left: FleetAction, visit: string) => {
		if (isSending(left)) return;
		const { hostId, workspaceId: workspace, id } = left;
		mutateAsync({ op: "open-hide", hostId, workspace, id, visit }).catch(
			() => {},
		);
	});
	// biome-ignore lint/correctness/useExhaustiveDependencies: a new board has the same item in another object.
	useEffect(() => {
		if (!item) return;
		// Nothing shows them then, so the launcher needn't either. It gets this after the ask, also when no words came yet.
		return () => leave(item, visit);
	}, [key]);
	if (key === null || hasWords) return { isComing: false, hasNone: false };
	const hasNone = late === key || (told?.key === key && !told.shows);
	return { isComing: !hasNone && asked === key, hasNone };
}
