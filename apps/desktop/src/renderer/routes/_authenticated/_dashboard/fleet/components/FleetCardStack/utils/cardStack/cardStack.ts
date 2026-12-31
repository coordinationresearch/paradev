import {
	animate,
	cancelFrame,
	frame,
	type MotionValue,
	motionValue,
} from "framer-motion";
import {
	BEHIND,
	type Box,
	clamp,
	gathered,
	grown,
	inSlot,
	outline,
	SHOWN,
	shownMask,
} from "../cardShape";

/** The app's springs for its Context stack. */
const PLACE = { stiffness: 95, damping: 15 };
const COMES = { stiffness: 240, damping: 28 };
const GOES = { stiffness: 105, damping: 16 };
/** The card that goes round is at its highest after this long. */
const RISE_S = 0.21;
const RISE_EASE = [0.3, 0.7, 0.4, 1] as const;
const HIGHEST = 72;
/** The words of the card that comes to the front, later when it first has to come down over the other one. */
const WORDS_COME = {
	1: { duration: 0.15, delay: 0.05 },
	"-1": { duration: 0.15, delay: 0.2 },
};
const WORDS_GO = { duration: 0.12 };
const WORDS_FROM = 10;
/** Cards that come this soon after the chat opened were there before, so they don't grow. */
const OPENS_MS = 500;
/** Under the pointer the cards behind move down this much more each. */
const FAN = 2;
/** Near enough that nobody sees the rest of the way, in cards and in points. */
const NEAR = { cards: 0.01, points: 0.3 };

interface Spring {
	value: MotionValue<number>;
	to: number;
	near: number;
}

interface Layer {
	glass: HTMLElement;
	card: HTMLElement;
	content: HTMLElement;
	/** 0 is in front. */
	slot: Spring;
	height: Spring;
	/** How far it came in: 0 not at all, 1 whole. */
	shown: Spring;
	/** How far up it is lifted. */
	lift: Spring;
	/** How far its words show: only the front one's do. */
	words: Spring;
	/** Where its words come from, in points. */
	wordsFrom: number;
	/** Its height with all of its content. */
	own: number;
	isPlaced: boolean;
	hasGrown: boolean;
	isLeaving: boolean;
	box: Box | null;
	/** As it leaves: its size, of 1, and how much of it still shows. */
	size: number;
	shows: number;
}

export type CardStack = ReturnType<typeof createCardStack>;

/**
 * Moves the cards over the message box as the app's Context stack does. Each
 * card's place, height and way in are springs, and every step of them draws all
 * cards. At rest it draws nothing. Going on, the front card lifts off and drops
 * in at the back as the next one comes up. Going back, the last one lifts from
 * the back and comes down in front.
 */
export function createCardStack(onGone: (key: string) => void) {
	const layers = new Map<string, Layer>();
	let root: HTMLElement | null = null;
	/** The cards that stay, the front one first. */
	let order: readonly string[] = [];
	const bornAt = performance.now();
	let isStill = true;
	/** The card going round, and whether it is over the others yet or still. */
	let round: { key: string; isOver: boolean } | null = null;

	const spring = (at: number, near: number): Spring => {
		const value = motionValue(at);
		value.on("change", schedule);
		return { value, to: at, near };
	};
	const jump = (spring: Spring, to: number) => {
		spring.to = to;
		spring.value.jump(to);
	};
	const move = (
		spring: Spring,
		to: number,
		feel: typeof PLACE,
		done?: () => void,
	) => {
		if (spring.to === to) return;
		if (isStill) {
			jump(spring, to);
			done?.();
			return;
		}
		spring.to = to;
		animate(spring.value, to, {
			type: "spring",
			...feel,
			restDelta: spring.near,
			restSpeed: spring.near * 10,
			onComplete: () => {
				if (spring.to !== to) return;
				done?.();
				schedule();
			},
		});
	};
	const fan = spring(0, NEAR.points);

	const staying = () =>
		order.flatMap((key) => {
			const layer = layers.get(key);
			return layer ? [{ key, layer }] : [];
		});

	const lift = (key: string, isOver: boolean) => {
		const layer = layers.get(key);
		if (!layer?.box || isStill) return;
		const { lift } = layer;
		const to = Math.min(HIGHEST, layer.box.h * 0.7);
		const turn = { key, isOver };
		round = turn;
		lift.to = to;
		animate(lift.value, to, {
			duration: RISE_S,
			ease: RISE_EASE,
			onComplete: () => {
				if (round === turn) round = null;
				move(lift, 0, PLACE);
				schedule();
			},
		});
	};

	/** Shows the front card's words as it comes, and takes the others' away at once. */
	const speak = (layer: Layer, isFront: boolean, by: 1 | -1) => {
		const { words } = layer;
		const to = isFront ? 1 : 0;
		if (words.to === to) return;
		if (isStill) return jump(words, to);
		words.to = to;
		layer.wordsFrom = by * WORDS_FROM;
		animate(words.value, to, {
			...(isFront ? WORDS_COME[by === 1 ? "1" : "-1"] : WORDS_GO),
			ease: "easeOut",
		});
	};

	/** Gives each card its place and height to go to. */
	const aim = () => {
		const cards = staying();
		const front = cards[0]?.layer;
		const isThere = isStill || performance.now() - bornAt < OPENS_MS;
		for (const { layer } of cards) {
			if (root) layer.content.style.width = `${root.clientWidth}px`;
			layer.own = layer.content.offsetHeight;
		}
		for (const [slot, { layer }] of cards.entries()) {
			// One behind is as tall as the front one, so none shows over it.
			const height = front?.own ?? layer.own;
			if (layer.isPlaced && isThere) {
				// The chat still opens, so what changes is its first look.
				jump(layer.slot, slot);
				jump(layer.height, height);
			} else if (layer.isPlaced) {
				move(layer.slot, slot, PLACE);
				move(layer.height, height, PLACE);
			} else {
				layer.isPlaced = true;
				layer.hasGrown = isThere;
				jump(layer.slot, slot);
				jump(layer.height, height);
				if (layer.hasGrown) jump(layer.shown, 1);
				// They come with the card itself.
				if (slot === 0) jump(layer.words, 1);
			}
			move(layer.shown, 1, COMES, () => {
				layer.hasGrown = true;
			});
		}
		if (root) {
			const behind = Math.min(SHOWN, cards.length) - 1;
			root.style.height = front
				? `${front.own + behind * BEHIND.under}px`
				: "0px";
		}
	};

	const paint = () => {
		if (!root) return;
		const width = root.clientWidth;
		const cards = staying();
		const deepest = Math.max(
			0,
			...cards.map(
				({ layer }) => layer.slot.value.get() * clamp(layer.shown.value.get()),
			),
		);
		const look = { width, deepest, fan: fan.value.get() };
		for (const layer of layers.values()) {
			const place = inSlot(
				Math.max(0, layer.slot.value.get()),
				layer.height.value.get(),
				look,
			);
			const at = layer.shown.value.get();
			const last = layer.isLeaving ? gathered(place, at) : null;
			const box =
				last?.box ?? (layer.hasGrown ? place : grown(place, at, width));
			layer.size = last?.size ?? 1;
			layer.shows = last?.shows ?? 1;
			layer.box = { ...box, foot: box.foot + layer.lift.value.get() };
		}
		// Back to front. The card going round is over the others on one half of its way and under them on the other.
		const drawn = cards.toReversed();
		const turning = round && drawn.find(({ key }) => key === round?.key);
		if (turning) {
			drawn.splice(drawn.indexOf(turning), 1);
			if (round?.isOver) drawn.push(turning);
			else drawn.unshift(turning);
		}
		for (const [n, { layer }] of drawn.entries()) {
			const depth = drawn.length - 1 - n;
			draw(layer, {
				depth,
				over: drawn
					.slice(n + 1)
					.flatMap(({ layer }) => (layer.box ? [layer.box] : [])),
				// One from out of sight shows on its way in.
				isHidden: Math.min(depth, layer.slot.value.get()) > SHOWN - 0.5,
			});
		}
		for (const layer of layers.values()) {
			if (layer.isLeaving) {
				draw(layer, { depth: -1, over: [], isHidden: false });
			}
		}
	};

	function schedule() {
		frame.render(paint);
	}

	/** Its content or the stack changed size. */
	const resized = new ResizeObserver(() => {
		aim();
		schedule();
	});

	return {
		/** A card's parts, once they are on the page. Returns their way out. */
		add: (
			key: string,
			parts: Pick<Layer, "glass" | "card" | "content">,
		): (() => void) => {
			const layer: Layer = {
				...parts,
				slot: spring(0, NEAR.cards),
				height: spring(0, NEAR.points),
				shown: spring(0, NEAR.cards / 2),
				lift: spring(0, NEAR.points),
				words: spring(0, NEAR.cards),
				...{ wordsFrom: 0, own: 0, box: null, size: 1, shows: 1 },
				...{ isPlaced: false, hasGrown: false, isLeaving: false },
			};
			layers.set(key, layer);
			resized.observe(parts.content);
			return () => {
				resized.unobserve(parts.content);
				for (const spring of [
					layer.slot,
					layer.height,
					layer.shown,
					layer.lift,
					layer.words,
				]) {
					spring.value.destroy();
				}
				if (layers.get(key) === layer) layers.delete(key);
			};
		},
		/** Before the frame in which they change: which cards there are, the front one first. */
		arrange: (
			next: readonly string[],
			{
				by,
				isReduced,
				element,
			}: {
				/** Which way the user went, when another one is in front. */
				by: 1 | -1;
				isReduced: boolean;
				element: HTMLElement | null;
			},
		) => {
			if (element !== root) {
				if (root) resized.unobserve(root);
				if (element) resized.observe(element);
				root = element;
			}
			isStill = isReduced;
			const [was] = order;
			const [front] = next;
			const isTurn =
				was !== undefined &&
				front !== undefined &&
				was !== front &&
				order.length === next.length &&
				next.every((key) => order.includes(key));
			order = next;
			for (const [key, layer] of layers) {
				layer.isLeaving = !next.includes(key);
				if (layer.isLeaving) {
					move(layer.shown, 0, GOES, () => onGone(key));
				}
			}
			if (isTurn) lift(by === 1 ? was : front, by === 1);
			aim();
			for (const [slot, { layer }] of staying().entries()) {
				speak(layer, slot === 0, isTurn ? by : 1);
			}
			paint();
		},
		fanOut: (isOut: boolean) => move(fan, isOut ? FAN : 0, PLACE),
		stop: () => {
			cancelFrame(paint);
			resized.disconnect();
			root = null;
		},
	};
}

/** Draws one card where its box is. */
function draw(
	{ glass, card, content, box, isLeaving, hasGrown, ...layer }: Layer,
	{
		depth,
		over,
		isHidden,
	}: {
		/** How many cards are over it. */
		depth: number;
		/** Where those are. */
		over: readonly Box[];
		isHidden: boolean;
	},
) {
	if (!box) return;
	const at = layer.shown.value.get();
	const { size, shows } = layer;
	const comes = isLeaving || hasGrown ? 1 : clamp((at - 0.22) / 0.55);
	const spoken = clamp(layer.words.value.get());
	const words = comes * spoken;
	const place = {
		display: isHidden ? "none" : "",
		left: `${box.x}px`,
		bottom: `${box.foot}px`,
		width: `${box.w}px`,
		height: `${box.h}px`,
	};
	// A clip path would take the glass's blur away, and a mask doesn't.
	const maskImage = shownMask(box, over);
	Object.assign(glass.style, {
		...place,
		borderRadius: `${box.r}px`,
		maskImage,
		opacity: String(isLeaving ? shows : hasGrown ? 1 : clamp(at / 0.3)),
	});
	Object.assign(card.style, {
		...place,
		maskImage,
		clipPath: `path("${outline(box)}")`,
		opacity: String(shows),
		zIndex: String(20 - depth),
	});
	Object.assign(content.style, {
		// Its words shrink with it, and aren't cut off by its closing sides.
		scale: size < 1 ? String(size) : "",
		opacity: String(words),
		translate: spoken < 1 ? `0 ${(1 - spoken) * layer.wordsFrom}px` : "",
		filter: words < 1 ? `blur(${(1 - words) * 5}px)` : "",
	});
}
