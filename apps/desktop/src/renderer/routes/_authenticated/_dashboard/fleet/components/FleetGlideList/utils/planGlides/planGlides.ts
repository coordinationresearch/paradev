/** A row or heading of the list, and where it lies. */
export interface Place<E> {
	element: E;
	/** The session a row is for, null for a heading. */
	id: string | null;
	/** The section that lists it, since a session can have a row in several. */
	section: string;
	top: number;
	height: number;
}

export interface GlidePlan<E> {
	/** Each element that moved, and how far from its new place it starts. */
	glides: { element: E; from: number; isCarried: boolean }[];
	arrivals: E[];
	/** What must be drawn in its place now, even if a glide still has it elsewhere. */
	settled: E[];
}

/** This many rows can come and go at once in any list, however short. */
const FEW = 8;
/** A move past more than its neighbour, in row heights. */
const CARRIED_ROWS = 1.5;

/**
 * How far to scroll with the list so what the user sees stays put: as far as the
 * row in view that moved least. A change above the view then moves nothing in it.
 */
export function heldScroll<E>(
	before: readonly Place<E>[],
	after: ReadonlyMap<E, Place<E>>,
	isInView: (place: Place<E>) => boolean,
): number {
	let held: number | null = null;
	for (const place of before) {
		const now = after.get(place.element);
		if (!now || !isInView(place)) continue;
		const moved = now.top - place.top;
		if (held === null || Math.abs(moved) < Math.abs(held)) held = moved;
	}
	return held ?? 0;
}

/**
 * Where each row starts so it is seen going from its old place to its new one.
 * A session that changed folders is drawn as a new row, so it starts where its
 * old row was. A list with mostly other rows, as after a change of view, is
 * another list, and nothing in it glides.
 */
export function planGlides<E>({
	before,
	after,
	lagOf,
	scrolledBy,
	viewTop,
	viewHeight,
}: {
	before: readonly Place<E>[];
	after: readonly Place<E>[];
	/** How far a glide still running has an element from its place. */
	lagOf: (element: E) => number;
	/** How far the list was scrolled along with this change. */
	scrolledBy: number;
	/** Where the view starts in the list, after that scroll. */
	viewTop: number;
	viewHeight: number;
}): GlidePlan<E> {
	const stays = new Set(after.map(({ element }) => element));
	const old = new Map(before.map((place) => [place.element, place]));
	const isNew = ({ element }: Place<E>) => !old.has(element);
	const gone = before.filter(
		({ id, element }) => id !== null && !stays.has(element),
	);
	const carried = new Map<E, Place<E>>();
	/** Its own section's old row first, then any other one it left. */
	for (const isSameSection of [true, false]) {
		for (const place of after) {
			if (!isNew(place) || carried.has(place.element)) continue;
			const at = gone.findIndex(
				({ id, section }) =>
					id === place.id && (!isSameSection || section === place.section),
			);
			const [from] = at < 0 ? [] : gone.splice(at, 1);
			if (from) carried.set(place.element, from);
		}
	}

	const plan: GlidePlan<E> = { glides: [], arrivals: [], settled: [] };
	let kept = 0;
	for (const { element, top, height } of after) {
		const from = old.get(element) ?? carried.get(element);
		if (!from) {
			plan.arrivals.push(element);
			continue;
		}
		kept++;
		const shifted = from.top - top + scrolledBy;
		if (from.element === element && Math.abs(shifted) < 1) continue;
		const moved = shifted + lagOf(from.element);
		const end = top - viewTop;
		const start = end + moved;
		const isSeen = (at: number) => at > -height && at < viewHeight;
		if (Math.abs(moved) < 1 || (!isSeen(start) && !isSeen(end))) {
			plan.settled.push(element);
			continue;
		}
		plan.glides.push({
			element,
			from: Math.min(Math.max(start, -height), viewHeight) - end,
			isCarried: Math.abs(moved) > height * CARRIED_ROWS,
		});
	}

	const changed = plan.arrivals.length + before.length - kept;
	const isSameList =
		changed <= FEW ||
		(kept * 2 >= before.length && plan.arrivals.length <= kept);
	if (isSameList) return plan;
	return {
		glides: [],
		arrivals: [],
		settled: after.map(({ element }) => element),
	};
}
