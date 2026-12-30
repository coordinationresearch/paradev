import { cn } from "@superset/ui/utils";
import type { FleetAction } from "main/lib/fleet-actions";
import { useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { wordsItem } from "../../../../utils/fleetWords";
import { FLEET_GLASS_CLASSNAME } from "../../../FleetChatBox";
import {
	type CardLook,
	type CardPresses,
	FleetOpenCard,
} from "../../../FleetOpenCard";
import type { CardStack } from "../../utils/cardStack";

const EMPTY: CardLook = {
	words: null,
	fits: true,
	canSend: false,
	isComing: false,
	isOpening: false,
	hasReturn: false,
	hasKey: false,
};
const nothing = () => {};
/** Only the front card takes a press. */
const NO_PRESSES: CardPresses = {
	isAimed: () => false,
	onOpen: nothing,
	onSend: nothing,
	onTurn: nothing,
	onPutAway: nothing,
	onReturnFocus: nothing,
};

/** One card of the stack: its glass, and what it says over that. The stack writes where both are. */
export function StackLayer({
	action,
	stack,
	front,
	frontRef,
	place,
	count,
	isLeaving,
	onReturnFocus,
	onShow,
}: {
	action: FleetAction;
	stack: CardStack;
	/** Set for the card in front. */
	front: (CardPresses & { look: CardLook }) | null;
	/** Told which card is in front, and when it no longer is. */
	frontRef: (card: HTMLElement | null) => void;
	place: number;
	count: number;
	isLeaving: boolean;
	onReturnFocus: () => void;
	/** Brings it to the front, for a click on what shows of it there. */
	onShow: () => void;
}) {
	const key = wordsItem(action);
	const glassRef = useRef<HTMLDivElement>(null);
	const cardRef = useRef<HTMLElement>(null);
	const contentRef = useRef<HTMLDivElement>(null);
	useLayoutEffect(() => {
		const glass = glassRef.current;
		const card = cardRef.current;
		const content = contentRef.current;
		if (glass && card && content)
			return stack.add(key, { glass, card, content });
	}, [stack, key]);

	/** What it last showed in front, for its way to the back and until its words are here again. */
	const [last, setLast] = useState(EMPTY);
	const live = front?.look;
	const keep = useEffectEvent(() => {
		if (live && !live.isComing) setLast(live);
	});
	const { words, ...rest } = live ?? EMPTY;
	const drawn =
		live &&
		[words?.key, words?.state, words?.note, ...Object.values(rest)].join("\n");
	// biome-ignore lint/correctness/useExhaustiveDependencies: a look is new when what it shows is.
	useLayoutEffect(keep, [drawn]);
	const look = !live
		? last
		: live.isComing && last.words?.words.length
			? { ...live, words: last.words }
			: live;
	const { look: _, ...presses } = front ?? { ...NO_PRESSES, look: EMPTY };
	const isFront = front !== null;
	const giveFocusBack = useEffectEvent(onReturnFocus);
	useLayoutEffect(() => {
		const card = cardRef.current;
		if (!isFront || !card) return;
		frontRef(card);
		return () => {
			frontRef(null);
			// The button the user pressed can't keep the keys once its card is behind or gone.
			if (card.contains(document.activeElement)) giveFocusBack();
		};
	}, [isFront, frontRef]);
	return (
		<>
			<div
				ref={glassRef}
				aria-hidden
				className={cn(
					"pointer-events-none absolute will-change-[backdrop-filter]",
					FLEET_GLASS_CLASSNAME,
				)}
			/>
			{/* ↓ and ↑ in the message box do the same as a click on a card behind. */}
			<section
				ref={cardRef}
				aria-label={isFront ? "What to open" : undefined}
				aria-hidden={!isFront}
				data-fleet-open-card={isFront ? (action.kind ?? "") : undefined}
				data-fleet-words={isFront && look.words ? look.words.state : undefined}
				data-fleet-card-behind={isFront || isLeaving ? undefined : ""}
				className={cn(
					"absolute transition-colors duration-200 hover:bg-foreground/3",
					!isFront &&
						!isLeaving &&
						"bg-black/7 hover:bg-black/4 dark:bg-black/26 dark:hover:bg-black/16",
					isLeaving && "pointer-events-none",
				)}
				onMouseDown={(event) => {
					if (!isFront) event.preventDefault();
				}}
				onClick={isFront || isLeaving ? undefined : onShow}
			>
				<div
					ref={contentRef}
					inert={!isFront}
					className="absolute top-0 left-0 origin-top-left"
				>
					<FleetOpenCard
						{...presses}
						action={action}
						look={look}
						place={place}
						count={count}
					/>
				</div>
			</section>
		</>
	);
}
