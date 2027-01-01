/** A header where the list draws it, in px from the top of the list's content. */
export interface ListHeader {
	id: string;
	/** `stage` is a heading of One list, which gives way as a project does. */
	kind: "project" | "section" | "stage";
	top: number;
	height: number;
	/** False for a quiet project and for one in Inactive or Hidden, which never pin. */
	pins: boolean;
}

export interface ListView {
	scrollTop: number;
	/** The height of the scroller's visible part. */
	height: number;
}

export interface PinnedHeaders {
	top: ListHeader[];
	bottom: ListHeader[];
}

/** The list's own fade at an edge with rows past it, `--fade-edge-size` in packages/ui. */
export const FADE_PX = 24;

/** Scroll offsets land on fractions, so a header this close to its slot counts as in it. */
const SLACK_PX = 0.5;

export const stackHeight = (headers: readonly ListHeader[]): number =>
	headers.reduce((sum, header) => sum + header.height, 0);

/**
 * The headers stuck to one edge when it has room for `slots` projects, the
 * outermost first, and how many projects are past that edge. `gapOf` is a
 * header's distance inside the edge. A header sticks once it reaches the slot
 * it is drawn in, so its own row is covered at that moment and the header
 * doesn't move. A project past the last slot pushes out the farthest one; a
 * section header stays.
 */
function stick(
	headers: readonly ListHeader[],
	gapOf: (header: ListHeader) => number,
	slots: number,
): { stuck: ListHeader[]; projectsPast: number } {
	let stuck: ListHeader[] = [];
	let projectsPast = 0;
	for (const header of headers) {
		let before = stuck;
		if (header.kind !== "section") {
			if (slots === 0) continue;
			if (projectsPast >= slots) {
				const farthest = stuck.find((item) => item.kind !== "section");
				before = stuck.filter((item) => item !== farthest);
			}
		}
		if (gapOf(header) >= stackHeight(before) - SLACK_PX) break;
		stuck = [...before, header];
		if (header.kind !== "section") projectsPast++;
	}
	return { stuck, projectsPast };
}

/** None when the section headers alone take over a third of the view. */
function pinnableHeaders(
	headers: readonly ListHeader[],
	height: number,
): ListHeader[] {
	const pinnable = headers.filter((header) => header.pins);
	const sections = pinnable.filter((header) => header.kind === "section");
	return stackHeight(sections) > height / 3 ? [] : pinnable;
}

/**
 * The headers to draw over the list's top and bottom edges, each in list order.
 * Both groups together take at most a third of the view.
 * The sections keep their place in that third, and
 * the projects share the rest: the ends take turns keeping their nearest
 * header, so the ones farthest from view go first.
 */
export function pinHeaders(
	headers: readonly ListHeader[],
	view: ListView,
	projectHeight: number,
): PinnedHeaders {
	const third = view.height / 3;
	const pinnable = pinnableHeaders(headers, view.height);
	const sections = stackHeight(
		pinnable.filter((header) => header.kind === "section"),
	);
	const upward = [...pinnable].reverse();
	const atTop = (slots: number) =>
		stick(pinnable, (header) => header.top - view.scrollTop, slots);
	const atBottom = (slots: number) =>
		stick(
			upward,
			(header) => view.scrollTop + view.height - header.top - header.height,
			slots,
		);

	const limit = Math.floor((third - sections) / projectHeight);
	const above = atTop(limit).projectsPast;
	const below = atBottom(limit).projectsPast;
	let top = 0;
	let bottom = 0;
	while (top + bottom < limit && (top < above || bottom < below)) {
		if (top < above && (top <= bottom || bottom === below)) top++;
		else bottom++;
	}
	return {
		top: atTop(top).stuck,
		bottom: atBottom(bottom).stuck.reverse(),
	};
}

/**
 * The scroll offset that puts the row at `top` right under the headers pinned
 * once the list gets there. More of them pin on the way down, so today's group
 * is the wrong height to leave. A row with only blank space above it
 * goes back to the list's top.
 */
export function scrollTopUnderPins(
	headers: readonly ListHeader[],
	top: number,
	height: number,
	projectHeight: number,
): number {
	if (top < projectHeight) return 0;
	const fits = (room: number) => {
		const view = { scrollTop: top - room, height };
		return stackHeight(pinHeaders(headers, view, projectHeight).top) <= room;
	};
	// More room only ever unpins headers, and a third of the view always fits.
	let least = 0;
	let most = Math.ceil(height / 3);
	while (least < most) {
		const middle = Math.floor((least + most) / 2);
		if (fits(middle)) most = middle;
		else least = middle + 1;
	}
	return top - most;
}

/**
 * How far the list may fade at each edge, or null for its usual fade. The fade
 * ends where the nearest header starts, so a header reaches its slot as bright
 * as its pinned copy, and a pinned group has none under it.
 */
export function edgeFades(
	headers: readonly ListHeader[],
	view: ListView,
	contentHeight: number,
): { top: number | null; bottom: number | null } {
	const pinnable = pinnableHeaders(headers, view.height);
	const viewBottom = view.scrollTop + view.height;
	const size = (toHeader: number, toEnd: number) => {
		const px = Math.max(0, Math.min(toHeader, toEnd));
		return px < FADE_PX ? px : null;
	};
	const first = pinnable.at(0);
	const last = pinnable.at(-1);
	return {
		top: first ? size(first.top - view.scrollTop, view.scrollTop) : null,
		bottom: last
			? size(viewBottom - last.top - last.height, contentHeight - viewBottom)
			: null,
	};
}
