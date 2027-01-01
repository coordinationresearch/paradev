/** The parts of a card that a yes is for. */
const TEXTS = "[data-fleet-recipient], [data-fleet-message], [data-fleet-file]";
const BUTTON = "[data-fleet-send-words]";
/** Text may stick out of its box by a hair. */
const SLACK = 1;

export interface CardLook {
	/** Every line of who it goes to, of its words and of its files' names is inside all that could cut it off. */
	fits: boolean;
	/** Nothing is over any of them, such as a toast or a menu. */
	isClear: boolean;
	/** Where they and the button are. */
	at: string;
}

interface Box {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

/** Where an element's content can show: inside the window and every parent that clips. */
function clipOf(element: Element): Box {
	const box: Box = {
		left: 0,
		top: 0,
		right: window.innerWidth,
		bottom: window.innerHeight,
	};
	for (let at: Element | null = element; at; at = at.parentElement) {
		const { overflowX, overflowY } = getComputedStyle(at);
		if (overflowX === "visible" && overflowY === "visible") continue;
		const { left, top, right, bottom } = at.getBoundingClientRect();
		box.left = Math.max(box.left, left);
		box.top = Math.max(box.top, top);
		box.right = Math.min(box.right, right);
		box.bottom = Math.min(box.bottom, bottom);
	}
	return box;
}

/** Each line of text as it is drawn. */
function linesOf(text: Element): DOMRect[] {
	const range = document.createRange();
	range.selectNodeContents(text);
	return [...range.getClientRects()].filter(
		({ width, height }) => width > 0 && height > 0,
	);
}

/** Points along a line, so close that what fits between them hides no letter. */
function pointsAlong(from: number, to: number, step: number): number[] {
	const count = Math.max(1, Math.ceil((to - from) / step));
	return Array.from(
		{ length: count + 1 },
		(_, n) => from + ((to - from) * n) / count,
	);
}

/** Whether nothing is over the text at this point, neither another part of its card. */
function shows(card: Element, text: Element, x: number, y: number) {
	const top = document.elementFromPoint(x, y);
	return (
		top !== null &&
		card.contains(top) &&
		(text.contains(top) || top.contains(text))
	);
}

/** What the user can see of a card that would send a message. */
export function wholeView(card: Element): CardLook {
	const texts = [...card.querySelectorAll(TEXTS)];
	let fits = texts.length > 1;
	let isClear = true;
	const at: number[] = [];
	const place = ({ left, top, right, bottom }: Box) =>
		at.push(...[left, top, right, bottom].map(Math.round));
	for (const text of texts) {
		const clip = clipOf(text);
		const lines = linesOf(text);
		// A message of blank lines has nothing to read.
		if (lines.length === 0) fits = false;
		for (const line of lines) {
			place(line);
			const { left, top, right, bottom } = line;
			fits &&=
				left >= clip.left - SLACK &&
				top >= clip.top - SLACK &&
				right <= clip.right + SLACK &&
				bottom <= clip.bottom + SLACK;
			const ys = pointsAlong(top + 1, bottom - 1, 9);
			isClear &&= pointsAlong(left + 1, right - 1, 8).every((x) =>
				ys.every((y) => shows(card, text, x, y)),
			);
		}
	}
	const button = card.querySelector(BUTTON);
	if (button) place(button.getBoundingClientRect());
	return { fits, isClear, at: at.join(" ") };
}
