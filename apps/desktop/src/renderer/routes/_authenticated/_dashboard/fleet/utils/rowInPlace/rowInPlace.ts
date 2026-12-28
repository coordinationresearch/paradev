interface Place {
	scrollTop: number;
	/** Empty room over and under the list, where it is too short to scroll far enough. */
	above: number;
	below: number;
}

/**
 * The scroll that shows a row `offset` below the top of the view, with at most
 * `maxRoom` added at either end.
 */
export function planPlace({
	rowTop,
	offset,
	contentHeight,
	viewHeight,
	maxRoom,
}: {
	rowTop: number;
	offset: number;
	contentHeight: number;
	viewHeight: number;
	maxRoom: number;
}): Place {
	const wanted = rowTop - offset;
	const above = Math.min(Math.max(-wanted, 0), maxRoom);
	const scroll = Math.max(wanted, 0);
	const missing = scroll - (contentHeight - viewHeight);
	const below = scroll > 0 ? Math.min(Math.max(missing, 0), maxRoom) : 0;
	const lastScroll = Math.max(0, contentHeight + above + below - viewHeight);
	return { above, below, scrollTop: Math.min(scroll, lastScroll) };
}

/** A row's top on screen without the shift a drag gives it. */
function restingTop(row: HTMLElement): number {
	const { transform } = getComputedStyle(row);
	const shift = transform === "none" ? 0 : new DOMMatrix(transform).m42;
	return row.getBoundingClientRect().top - shift;
}

function setRoom(scroller: HTMLElement, above: number, below: number) {
	scroller.style.paddingTop = above > 0 ? `${above}px` : "";
	scroller.style.paddingBottom = below > 0 ? `${below}px` : "";
}

export function clearRoom(scroller: HTMLElement) {
	setRoom(scroller, 0, 0);
	scroller.style.overflowAnchor = "";
}

/** Scrolls the list so `row` starts at `top` on screen, whatever changed size around it. */
export function putRowAt(
	scroller: HTMLElement,
	row: HTMLElement,
	top: number,
	maxRoom = Number.POSITIVE_INFINITY,
) {
	const view = scroller.getBoundingClientRect();
	scroller.style.overflowAnchor = "none";
	// With a view of room at each end the content's own height can be read even
	// when it is shorter than the view.
	const room = view.height;
	setRoom(scroller, room, room);
	// That much room can also squeeze the list's siblings, which moves the list.
	const measuredTop = scroller.getBoundingClientRect().top;
	const place = planPlace({
		rowTop: restingTop(row) - measuredTop + scroller.scrollTop - room,
		offset: top - view.top,
		contentHeight: scroller.scrollHeight - 2 * room,
		viewHeight: view.height,
		maxRoom,
	});
	setRoom(scroller, place.above, place.below);
	scroller.scrollTop = place.scrollTop;
}
