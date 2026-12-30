import type { FleetAction } from "main/lib/fleet-actions";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { wordsItem } from "../../utils/fleetWords";
import type { CardLook, CardPresses } from "../FleetOpenCard";
import { StackLayer } from "./components/StackLayer";
import { createCardStack } from "./utils/cardStack";

/** A card and the place it says it has. One that left keeps both until it is out of sight. */
interface StackCard {
	key: string;
	action: FleetAction;
	place: number;
	count: number;
}

/**
 * What the session prepared, as a stack of cards over the chat's message box,
 * drawn and moved as the app's Context stack is. The front one is whole, and up to
 * two more show their edge under it.
 */
export function FleetCardStack({
	cards,
	front,
	by,
	look,
	frontRef,
	onShow,
	...presses
}: CardPresses & {
	cards: readonly FleetAction[];
	/** Which of them is in front, from 0. */
	front: number;
	/** Which way the user went to get there. */
	by: 1 | -1;
	/** What the front one shows. */
	look: CardLook;
	/** The front card, whole. */
	frontRef: (card: HTMLElement | null) => void;
	onShow: (card: number) => void;
}) {
	const keys = cards.map(wordsItem);
	const [drawn, setDrawn] = useState<readonly StackCard[]>([]);
	const [stack] = useState(() =>
		createCardStack((gone) =>
			setDrawn((drawn) => drawn.filter(({ key }) => key !== gone)),
		),
	);
	const here = cards.map((action, n) => ({
		...{ key: wordsItem(action), action },
		...{ place: n + 1, count: cards.length },
	}));
	const isSame =
		here.length === drawn.filter(({ key }) => keys.includes(key)).length &&
		here.every((card) =>
			drawn.some(
				({ key, action, place, count }) =>
					key === card.key &&
					action === card.action &&
					place === card.place &&
					count === card.count,
			),
		);
	const all = [...here, ...drawn.filter(({ key }) => !keys.includes(key))];
	if (!isSame) setDrawn(all);

	const root = useRef<HTMLDivElement>(null);
	// Each change draws before its first frame, so no card is ever drawn out of place.
	useLayoutEffect(() => {
		stack.arrange([...keys.slice(front), ...keys.slice(0, front)], {
			by,
			// Read each time, since the user can change it while the app runs.
			isReduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
			element: root.current,
		});
	});
	useEffect(() => () => stack.stop(), [stack]);

	if (all.length === 0) return null;
	return (
		<div
			ref={root}
			// Session recordings and click capture skip it.
			// As far in from the message box as the app's stack, where there is room.
			className="ph-no-capture @min-[26rem]/cards:mx-[18px] relative"
			onPointerEnter={() => stack.fanOut(true)}
			onPointerLeave={() => stack.fanOut(false)}
		>
			{all.map(({ key, action, place, count }) => {
				const at = keys.indexOf(key);
				return (
					<StackLayer
						key={key}
						action={action}
						stack={stack}
						front={at === front ? { ...presses, look } : null}
						frontRef={frontRef}
						place={place}
						count={count}
						isLeaving={at < 0}
						onReturnFocus={presses.onReturnFocus}
						onShow={() => onShow(at)}
					/>
				);
			})}
		</div>
	);
}
