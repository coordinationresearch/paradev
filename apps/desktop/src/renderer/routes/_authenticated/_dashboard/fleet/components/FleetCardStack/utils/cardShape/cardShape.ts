/** Cards drawn at once: the one in front and two behind it. */
export const SHOWN = 3;
/** How far each card behind shows under the one before it, and how far in. */
export const BEHIND = { under: 5.25, inset: 9 };
export const RADIUS = 20;
/** What a new card grows out of: a pill in the middle of the message box's top edge. */
const PILL = { w: 168, h: 30, under: 2 };
/** A card that leaves is gone at this much of its way, so no part outlasts the others. */
const GATHERED = 0.1;

/** A card on screen, from the stack's left edge and up from its foot. */
export interface Box {
	x: number;
	/** Its lower edge. Less than 0 is under the stack's foot. */
	foot: number;
	w: number;
	h: number;
	r: number;
}

export const clamp = (value: number) => Math.min(1, Math.max(0, value));
const between = (from: number, to: number, at: number) =>
	from + (to - from) * at;

/**
 * A card in its place: 0 is in front, 1 behind it. The front one stands as far
 * up as the deepest one shows. `fan` moves the ones behind down from it.
 */
export function inSlot(
	slot: number,
	h: number,
	{ width, deepest, fan }: { width: number; deepest: number; fan: number },
): Box {
	const x = BEHIND.inset * slot;
	const rise = BEHIND.under * Math.min(SHOWN - 1, deepest);
	return {
		...{ x, w: Math.max(0, width - 2 * x), h },
		foot: rise - (BEHIND.under + fan) * slot,
		r: Math.min(RADIUS, h / 2),
	};
}

/** A new card on its way from the pill to its place. */
export function grown(place: Box, at: number, width: number): Box {
	const way = clamp(at);
	const w = Math.min(place.w, between(PILL.w, place.w, way));
	const h = Math.min(place.h, between(PILL.h, place.h, way));
	return {
		...{ w, h },
		x: between((width - PILL.w) / 2, place.x, way),
		foot: between(PILL.under, place.foot, way),
		r: Math.min(RADIUS, h / 2),
	};
}

/** A card that leaves, drawn whole into the middle of its own foot: its size, of 1, and how much of it still shows. */
export function gathered(
	place: Box,
	at: number,
): { box: Box; size: number; shows: number } {
	const size = clamp((at - GATHERED) / (1 - GATHERED));
	const w = place.w * size;
	return {
		box: {
			...{ w, h: place.h * size, r: place.r * size },
			x: place.x + (place.w - w) / 2,
			foot: place.foot,
		},
		size,
		shows: clamp((at - GATHERED) / (0.9 - GATHERED)),
	};
}

/** A box's outline as a path, in the points of another box. */
export function outline(box: Box, of: Box = box): string {
	const x = box.x - of.x;
	const y = of.foot + of.h - box.foot - box.h;
	const { w, h } = box;
	const r = Math.max(0, Math.min(box.r, w / 2, h / 2));
	const arc = (toX: number, toY: number) => `A${r} ${r} 0 0 1 ${toX} ${toY}`;
	return [
		`M${x + r} ${y} H${x + w - r}`,
		arc(x + w, y + r),
		`V${y + h - r}`,
		arc(x + w - r, y + h),
		`H${x + r}`,
		arc(x, y + h - r),
		`V${y + r}`,
		`${arc(x + r, y)} Z`,
	].join(" ");
}

/** What shows of a card: all of it but where the ones over it are. */
export function shownMask(box: Box, over: readonly Box[]): string {
	if (over.length === 0) return "none";
	const size = `width='${box.w}' height='${box.h}'`;
	const holes = over.map(
		(each) => `<path fill='#000' d='${outline(each, box)}'/>`,
	);
	const mask = `<mask id='m'><rect ${size} fill='#fff'/>${holes.join("")}</mask>`;
	const svg = `<svg xmlns='http://www.w3.org/2000/svg' ${size}>${mask}<path mask='url(#m)' d='${outline(box)}'/></svg>`;
	return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
