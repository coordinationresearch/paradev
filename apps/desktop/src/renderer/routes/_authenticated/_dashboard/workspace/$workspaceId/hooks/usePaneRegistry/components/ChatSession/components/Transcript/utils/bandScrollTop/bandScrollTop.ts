type Place = {
	/** The message's edges, from the top of what the viewport scrolls. */
	top: number;
	bottom: number;
	/** How much of the viewport nothing covers. */
	view: number;
	scrollTop: number;
	max: number;
	direction: 1 | -1;
};

const PAGE = 0.5;

const within = (to: number, { scrollTop, max }: Place): number | null => {
	const top = Math.round(Math.min(max, Math.max(0, to)));
	return Math.abs(top - scrollTop) < 1 ? null : top;
};

/**
 * the app's rule for a message the arrows land on: it stays in the middle third,
 * so what comes after it that way shows too. One taller than the view shows
 * the edge the user came in by. Null leaves the chat where it is.
 */
export function bandScrollTop(place: Place): number | null {
	const { top, bottom, view, scrollTop, direction } = place;
	const third = view / 3;
	const isTall = bottom - top > view;
	let to = scrollTop;
	if (direction > 0) {
		if (bottom > scrollTop + 2 * third) to = Math.min(bottom - 2 * third, top);
		else if (top < scrollTop) to = top;
	} else if (isTall) {
		if (bottom < scrollTop + third) to = bottom - view;
	} else if (top < scrollTop + third) to = Math.max(top - third, bottom - view);
	else if (bottom > scrollTop + view) to = bottom - view;
	return within(to, place);
}

/** Half a view on through a message taller than the view; null once its edge that way shows. */
export function pageWithin(place: Place): number | null {
	const { top, bottom, view, scrollTop, direction } = place;
	if (bottom - top <= view) return null;
	if (direction > 0)
		return bottom <= scrollTop + view + 1
			? null
			: within(Math.min(scrollTop + view * PAGE, bottom - view), place);
	return top >= scrollTop - 1
		? null
		: within(Math.max(scrollTop - view * PAGE, top), place);
}
