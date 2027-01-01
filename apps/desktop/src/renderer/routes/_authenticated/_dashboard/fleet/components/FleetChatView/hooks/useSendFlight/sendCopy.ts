import {
	BUBBLE_CLIP,
	BUBBLE_RADIUS,
	TAIL_HANG,
} from "../../../../../workspace/$workspaceId/hooks/usePaneRegistry/components/ChatSession/components/Transcript/components/UserMessageRow/components/UserBubble";
import {
	LASTS,
	type Place,
	sendAt,
	TAIL_AT,
} from "../../../../utils/sendCurve";

/** The message box when the user pressed Return, and where its words began. */
export interface Press {
	box: HTMLElement;
	field: Place;
	words: { left: number; top: number };
}

const STEPS = Math.ceil(LASTS * 60);
const TAIL_MS = 180;
/** How much of the copy shows through the glass of the box. */
const THROUGH_GLASS = 0.62;
/** The words are cut only at the copy's right and bottom edges. */
const UNCUT = 64;
const FILL = "var(--fleet-said)";

type Now = ReturnType<typeof sendAt>;
type Moves = [element: HTMLElement, transform: (now: Now) => string][];

function part(
	style: Partial<CSSStyleDeclaration>,
	...inside: HTMLElement[]
): HTMLElement {
	const element = document.createElement("div");
	Object.assign(element.style, {
		position: "absolute",
		left: "0",
		top: "0",
		...style,
	});
	element.append(...inside);
	return element;
}

const px = (value: number) => `${value}px`;

/**
 * The box's words on their way to `bubble`. It draws the shape from corners
 * that slide and bars that stretch, so only `transform` and `opacity` move and
 * a busy chat can't hold it up.
 */
export function sendCopy(
	{ box, field, words }: Press,
	bubble: HTMLElement,
	place: Place,
) {
	const { paddingLeft, paddingTop } = getComputedStyle(bubble);
	const indent = words.left - field.left - Number.parseFloat(paddingLeft);
	const drop = words.top - field.top - Number.parseFloat(paddingTop);
	const wide = Math.max(field.width, place.width) + UNCUT;
	const tall = Math.max(field.height, place.height) + UNCUT;
	const round = BUBBLE_RADIUS;
	let target = place;

	const animations: { animation: Animation; frames: () => Keyframe[] }[] = [];
	const layer = (opacity: number) => {
		const flat = { background: FILL, willChange: "transform" };
		const bar = () =>
			part({
				...flat,
				width: px(field.width),
				height: px(field.height),
				transformOrigin: "0 0",
			});
		const corner = (
			side: "TopLeft" | "TopRight" | "BottomLeft" | "BottomRight",
		) =>
			part({
				...flat,
				width: px(round),
				height: px(round),
				[`border${side}Radius`]: px(round),
			});
		const across = bar();
		const down = bar();
		const topRight = corner("TopRight");
		const bottomLeft = corner("BottomLeft");
		const bottomRight = corner("BottomRight");
		const text = bubble.cloneNode(true) as HTMLElement;
		text.querySelector("[data-bubble-fill]")?.remove();
		text.querySelector("[data-find-item]")?.removeAttribute("data-find-item");
		Object.assign(text.style, {
			position: "absolute",
			left: "0",
			top: "0",
			width: px(place.width),
			maxWidth: "none",
			margin: "0",
			opacity: "1",
			padding: getComputedStyle(bubble).padding,
			willChange: "transform",
		});
		const cut = part(
			{
				width: px(wide),
				height: px(tall),
				overflow: "hidden",
				willChange: "transform",
			},
			text,
		);
		const tail = part({
			right: "0",
			left: "auto",
			width: "100%",
			height: `calc(100% + ${px(TAIL_HANG)})`,
			background: FILL,
			clipPath: BUBBLE_CLIP,
		});
		const rise = part(
			{
				width: px(place.width),
				height: px(place.height),
				transformOrigin: "0 0",
				willChange: "transform",
			},
			across,
			down,
			corner("TopLeft"),
			topRight,
			bottomLeft,
			bottomRight,
			tail,
			part({ width: px(wide), height: px(tall), overflow: "hidden" }, cut),
		);
		const under = 2 * (round - 1);
		const moves: Moves = [
			[
				rise,
				({ left, top, scale }) =>
					`translate(${left}px, ${top}px) scale(${scale})`,
			],
			[
				across,
				({ width, height }) =>
					`translate(0px, ${round - 1}px) scale(${width / field.width}, ${Math.max(0, height - under) / field.height})`,
			],
			[
				down,
				({ width, height }) =>
					`translate(${round - 1}px, 0px) scale(${Math.max(0, width - under) / field.width}, ${height / field.height})`,
			],
			[topRight, ({ width }) => `translate(${width - round}px, 0px)`],
			[bottomLeft, ({ height }) => `translate(0px, ${height - round}px)`],
			[
				bottomRight,
				({ width, height }) =>
					`translate(${width - round}px, ${height - round}px)`,
			],
			[
				cut,
				({ width, height }) =>
					`translate(${width - wide}px, ${height - tall}px)`,
			],
			[
				text,
				({ width, height, open }) =>
					`translate(${wide - width + indent * open}px, ${tall - height + drop * open}px)`,
			],
		];
		for (const [element, transform] of moves) {
			const frames = () =>
				Array.from({ length: STEPS + 1 }, (_, step) => ({
					transform: transform(sendAt(field, target, (LASTS * step) / STEPS)),
				}));
			const animation = element.animate(frames(), {
				duration: LASTS * 1000,
				fill: "both",
			});
			animations.push({ animation, frames });
		}
		tail.animate([{ opacity: 0 }, { opacity: 1 }], {
			delay: TAIL_AT * 1000,
			duration: TAIL_MS,
			easing: "ease-out",
			fill: "both",
		});
		const carry = part({ willChange: "transform" }, rise);
		const window = part(
			{ width: "100%", overflow: "hidden", opacity: String(opacity) },
			carry,
		);
		return { window, carry };
	};

	const over = layer(1);
	const through = layer(THROUGH_GLASS);
	const root = part({ inset: "0" }, over.window, through.window);

	/** Carries the copy over by what its bubble's place moved, and cuts it at the top edge of the box. */
	const follow = (rest: Place, boxTop: number, seconds: number) => {
		if (
			Math.abs(rest.width - target.width) > 0.5 ||
			Math.abs(rest.height - target.height) > 0.5
		) {
			target = rest;
			for (const { animation, frames } of animations)
				(animation.effect as KeyframeEffect).setKeyframes(frames());
		}
		const planned = sendAt(field, target, seconds);
		const now = sendAt(field, rest, seconds);
		const x = now.left - planned.left;
		const y = now.top - planned.top;
		const edge = Math.round(
			boxTop + Math.min(0, field.top - boxTop) * planned.open,
		);
		Object.assign(over.window.style, { top: "0", height: px(edge) });
		Object.assign(through.window.style, { top: px(edge), height: "100%" });
		over.carry.style.transform = `translate(${x}px, ${y}px)`;
		through.carry.style.transform = `translate(${x}px, ${y - edge}px)`;
	};
	follow(place, field.top, 0);
	return { root, box, follow };
}
