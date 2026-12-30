export const SLIDE_MS = 450;
const STEPS = 24;
/** The gap between two rows, near enough. */
const CLEAR_PX = 8;

/** The phone's spring for its rows, 0.36 s with no bounce: the share of a slide still to go. */
function leftAt(ms: number): number {
	const at = ((2 * Math.PI) / 0.36) * (ms / 1000);
	return ms >= SLIDE_MS ? 0 : (1 + at) * Math.exp(-at);
}

const MOMENTS = Array.from(
	{ length: STEPS + 1 },
	(_, step) => (step / STEPS) * SLIDE_MS,
);
export const SPRING = `linear(${MOMENTS.map((ms) => (1 - leftAt(ms)).toFixed(4)).join(", ")})`;

/** When a row that slides this far over another one is clear of it. */
export function clearsAfter(distance: number): number {
	return MOMENTS.find((ms) => distance * leftAt(ms) <= CLEAR_PX) ?? SLIDE_MS;
}

export function reducesMotion(): boolean {
	return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** How far a slide still has a row from its place. */
export function slidBy(row: Element): number {
	const { transform } = getComputedStyle(row);
	return transform === "none" ? 0 : new DOMMatrixReadOnly(transform).m42;
}
