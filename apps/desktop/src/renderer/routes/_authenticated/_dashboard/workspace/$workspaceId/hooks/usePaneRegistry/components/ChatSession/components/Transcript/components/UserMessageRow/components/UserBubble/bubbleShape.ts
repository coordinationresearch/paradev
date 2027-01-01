/** One line of text and its padding, 36 px tall, has round ends. */
export const BUBBLE_RADIUS = 17;

/** The app draws its bubble with a radius of 15. The rest of the shape follows from that. */
const SCALE = BUBBLE_RADIUS / 15;
const px = (value: number) => `${Number((value * SCALE).toFixed(2))}px`;
const fromEnd = (value: number) => `calc(100% - ${px(value)})`;

/** Left of and above the box's bottom right corner. */
type Point = readonly [x: number, y: number];
const fromCorner = ([x, y]: Point) => `${fromEnd(x)} ${fromEnd(y)}`;

/** How far the tail hangs below the bubble. */
export const TAIL_HANG = Number((5.5 * SCALE).toFixed(2));

const TAIL_START: Point = [6.6, 8];
const TAIL_CURVES: readonly { first: Point; second: Point; to: Point }[] = [
	{ first: [7.6, 7], second: [8.1, 6.3], to: [8.1, 5.6] },
	{ first: [8, 4.1], second: [7.5, 2.8], to: [6.4, 1.5] },
	{ first: [5.7, 0.7], second: [6.1, 0], to: [7, 0.1] },
	{ first: [7.9, 0.2], second: [8.7, 0.6], to: [9.3, 1.05] },
];
const TAIL_END: Point = [16, 5.5];

const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const along = (from: Point, by: Point, times: number): Point => [
	from[0] + by[0] * times,
	from[1] + by[1] * times,
];
const outward = ([x, y]: Point): Point => {
	const length = Math.hypot(x, y);
	return [y / length, -x / length];
};

/** A corner between two edges, moved so that both edges move out by `by`. */
function movedOut(at: Point, before: Point, after: Point, by: number): Point {
	const a = outward(before);
	const b = outward(after);
	const both: Point = [a[0] + b[0], a[1] + b[1]];
	return along(at, both, by / (1 + a[0] * b[0] + a[1] * b[1]));
}

/**
 * A bubble with its tail at the bottom right, for a box that is `TAIL_HANG` taller than the bubble.
 * With `grow`, the box is that many pixels larger on each side, and so is the bubble, tail included.
 */
export function bubbleClip(grow = 0): string {
	const by = grow / SCALE;
	const inBox = ([x, y]: Point) => fromCorner([x + by, y + by]);
	const radius = px(15 + by);
	const side = fromEnd(20.5 + by);

	const joints = [TAIL_START, ...TAIL_CURVES.map(({ to }) => to)];
	const moved = joints.map((joint, index) => {
		const curve = TAIL_CURVES[index - 1];
		const next = TAIL_CURVES[index]?.first ?? TAIL_END;
		const after = minus(next, joint);
		return movedOut(
			joint,
			curve ? minus(joint, curve.second) : after,
			after,
			by,
		);
	});
	const curves = TAIL_CURVES.map(({ first, second, to }, index) => {
		const start = joints[index] as Point;
		const from = moved[index] as Point;
		const end = moved[index + 1] as Point;
		const stretch =
			Math.hypot(...minus(end, from)) / Math.hypot(...minus(to, start));
		const pull = along(from, minus(first, start), stretch);
		const push = along(end, minus(second, to), stretch);
		return `curve to ${inBox(end)} with ${inBox(pull)} / ${inBox(push)}`;
	});
	const last = joints.at(-1) as Point;
	const tailEnd = movedOut(TAIL_END, minus(TAIL_END, last), [1, 0], by);

	return `shape(${[
		`from ${radius} 0px`,
		`hline to ${fromEnd(15 + by)}`,
		`arc to 100% ${radius} of ${radius} cw`,
		`vline to ${side}`,
		`arc to ${inBox(moved[0] as Point)} of ${radius} cw`,
		...curves,
		`line to ${inBox(tailEnd)}`,
		`hline to ${radius}`,
		`arc to 0px ${side} of ${radius} cw`,
		`vline to ${radius}`,
		`arc to ${radius} 0px of ${radius} cw`,
		"close",
	].join(", ")})`;
}

export const BUBBLE_CLIP = bubbleClip();

/** The same bubble with no tail, for a box no taller than the bubble. */
export const taillessClip = (grow = 0): string =>
	`inset(0 round ${BUBBLE_RADIUS + grow}px)`;
