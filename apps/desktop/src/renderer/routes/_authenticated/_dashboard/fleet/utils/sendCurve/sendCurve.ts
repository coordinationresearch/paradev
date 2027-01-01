type Curve = readonly (readonly [seconds: number, value: number])[];

export interface Place {
	left: number;
	top: number;
	width: number;
	height: number;
}

/** How much of the way from the bubble's size to the box's is left. Measured from Messages, as in the app. */
const OPENS: Curve = [
	[0, 1],
	[0.018, 0.984],
	[0.034, 0.936],
	[0.052, 0.864],
	[0.069, 0.752],
	[0.087, 0.612],
	[0.104, 0.448],
	[0.12, 0.284],
	[0.138, 0.154],
	[0.155, 0.064],
	[0.172, 0.014],
	[0.189, 0],
];

/** Its scale, words and all. */
const SIZES: Curve = [
	[0, 1],
	[0.018, 0.967],
	[0.034, 0.944],
	[0.052, 0.916],
	[0.069, 0.89],
	[0.087, 0.864],
	[0.104, 0.84],
	[0.12, 0.82],
	[0.138, 0.806],
	[0.155, 0.793],
	[0.172, 0.782],
	[0.189, 0.777],
	[0.205, 0.782],
	[0.222, 0.794],
	[0.247, 0.827],
	[0.264, 0.847],
	[0.281, 0.868],
	[0.298, 0.885],
	[0.315, 0.904],
	[0.333, 0.918],
	[0.351, 0.933],
	[0.368, 0.947],
	[0.386, 0.959],
	[0.403, 0.969],
	[0.437, 0.983],
	[0.471, 0.993],
	[0.506, 0.998],
	[0.529, 1],
];

/** How far its middle is from the box's to its own. */
const RISES: Curve = [
	[0, 0],
	[0.052, 0.015],
	[0.069, 0.036],
	[0.087, 0.11],
	[0.104, 0.187],
	[0.12, 0.256],
	[0.138, 0.344],
	[0.155, 0.411],
	[0.172, 0.5],
	[0.189, 0.578],
	[0.205, 0.644],
	[0.222, 0.711],
	[0.247, 0.825],
	[0.264, 0.873],
	[0.281, 0.911],
	[0.298, 0.945],
	[0.315, 0.964],
	[0.333, 0.98],
	[0.351, 1],
	[0.368, 1.015],
	[0.403, 1.025],
	[0.454, 1.025],
	[0.529, 1.015],
	[0.572, 1],
];

/** The spring its right edge follows. */
const RESPONSE = 0.52;
const DAMPING = 0.745;

export const TAIL_AT = 0.2;
export const LASTS = 0.58;

function valueAt(seconds: number, curve: Curve): number {
	let before = curve[0] ?? [0, 0];
	for (const next of curve) {
		if (next[0] >= seconds) {
			const span = next[0] - before[0];
			const share = span > 0 ? (seconds - before[0]) / span : 1;
			return before[1] + (next[1] - before[1]) * share;
		}
		before = next;
	}
	return before[1];
}

/** The copy of a sent message, on its way from the box to its bubble. Its size comes before `scale`. */
export function sendAt(box: Place, bubble: Place, seconds: number) {
	if (seconds >= LASTS) return { ...bubble, scale: 1, open: 0 };
	const open = valueAt(seconds, OPENS);
	const scale = valueAt(seconds, SIZES);
	const speed = (2 * Math.PI) / RESPONSE;
	const damped = speed * Math.sqrt(1 - DAMPING * DAMPING);
	const spring =
		1 -
		Math.exp(-DAMPING * speed * seconds) *
			(Math.cos(damped * seconds) +
				((DAMPING * speed) / damped) * Math.sin(damped * seconds));
	const width = bubble.width + (box.width - bubble.width) * open;
	const height = bubble.height + (box.height - bubble.height) * open;
	const from = box.left + box.width;
	const right = from + (bubble.left + bubble.width - from) * spring;
	const start = box.top + box.height / 2;
	const end = bubble.top + bubble.height / 2;
	const middle = Math.min(
		start,
		start + (end - start) * valueAt(seconds, RISES),
	);
	return {
		left: right - scale * width,
		top: middle - (scale * height) / 2,
		width,
		height,
		scale,
		open,
	};
}
