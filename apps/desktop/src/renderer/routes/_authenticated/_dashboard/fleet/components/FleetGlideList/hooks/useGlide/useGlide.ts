import { type RefObject, useEffect, useLayoutEffect, useRef } from "react";
import { sectionOf } from "../../../../utils/activeRowScroll";
import {
	clearsAfter,
	reducesMotion,
	SLIDE_MS,
	SPRING,
} from "../../../../utils/rowSlide";
import { heldScroll, type Place, planGlides } from "../../utils/planGlides";

const FADE_MS = 220;
/** A drop's writes can reach the list this late, and its rows are in place already. */
const DROP_MS = 1000;
/** The list still scrolls this long after a scroll event. */
const SCROLLING_MS = 100;

/** What moves as one: each row, and each heading or "Show N more" line. */
const PARTS = "[data-fleet-row], [data-fleet-glide]";
/** On the list while it glides, so a row isn't cut off by the folder it leaves or joins. */
const GLIDING = "data-fleet-gliding";

/** Where `element` lies in `list`, whatever a glide or drag draws. */
function topIn(list: HTMLElement, element: HTMLElement): number {
	let top = 0;
	let node: Element | null = element;
	while (node instanceof HTMLElement && node !== list) {
		top += node.offsetTop;
		node = node.offsetParent;
	}
	return top;
}

/** Whether an element is in a folder that is folded or folding, which can keep its rows on the page. */
function foldsIn(list: HTMLElement) {
	const known = new Map<Element, boolean>([[list, false]]);
	const isFolded = (element: Element | null): boolean => {
		if (!element) return false;
		const seen = known.get(element);
		if (seen !== undefined) return seen;
		const isShut =
			element instanceof HTMLElement &&
			(element.inert ||
				(element.offsetHeight === 0 && element.offsetParent !== null));
		const folded = isShut || isFolded(element.parentElement);
		known.set(element, folded);
		return folded;
	};
	return isFolded;
}

/** The rows and headings the user can see or scroll to. */
function readPlaces(list: HTMLElement): Place<HTMLElement>[] {
	const isFolded = foldsIn(list);
	return [...list.querySelectorAll<HTMLElement>(PARTS)]
		.filter((element) => element.offsetParent !== null && !isFolded(element))
		.map((element) => ({
			element,
			id: element.dataset.fleetRow ?? null,
			section: sectionOf(element),
			top: topIn(list, element),
			height: element.offsetHeight,
		}));
}

/**
 * Glides the rows and headings of the sidebar's list to their new places when
 * one moves, joins or leaves, on the spring a chat's messages slide on. A new
 * row fades in once the others are out of its way.
 *
 * It reads the page and not the data, so it covers every section, project and
 * view. Folding keeps its own animation, and `isDragging` leaves the rows to
 * the drag, as scrolling does. Each change also keeps what the user sees in place when the list is
 * scrolled, which the browser gets wrong when the row it follows is the one
 * that moved.
 */
export function useGlide(
	listRef: RefObject<HTMLElement | null>,
	isDragging: boolean,
) {
	const drag = useRef({ isDragging, endedAt: Number.NEGATIVE_INFINITY });
	const endGlides = useRef(() => {});
	useLayoutEffect(() => {
		if (isDragging) endGlides.current();
		else if (drag.current.isDragging) drag.current.endedAt = performance.now();
		drag.current.isDragging = isDragging;
	}, [isDragging]);

	useEffect(() => {
		const list = listRef.current;
		const scroller = list?.parentElement;
		if (!list || !scroller) return;

		let places: Place<HTMLElement>[] = [];
		let scrolled = 0;
		let scrolledAt = Number.NEGATIVE_INFINITY;
		const running = new Map<
			HTMLElement,
			{ animation: Animation; from: number }
		>();
		const remember = () => {
			places = readPlaces(list);
			scrolled = scroller.scrollTop;
		};
		const onScroll = () => {
			// The scroll that kept a change in place is already counted.
			if (scroller.scrollTop === scrolled) return;
			scrolled = scroller.scrollTop;
			scrolledAt = performance.now();
		};
		const lagOf = (element: HTMLElement) => {
			const glide = running.get(element);
			const progress = glide?.animation.effect?.getComputedTiming().progress;
			return glide ? glide.from * (1 - (progress ?? 1)) : 0;
		};
		const end = (element: HTMLElement) => {
			const glide = running.get(element);
			if (!glide) return;
			running.delete(element);
			glide.animation.onfinish = null;
			glide.animation.cancel();
			element.style.zIndex = "";
			if (running.size === 0) list.removeAttribute(GLIDING);
		};
		const endAll = () => {
			for (const element of [...running.keys()]) end(element);
		};
		endGlides.current = endAll;
		const glide = (element: HTMLElement, from: number, isCarried: boolean) => {
			const animation = element.animate(
				[{ transform: `translateY(${from}px)` }, { transform: "none" }],
				{ duration: SLIDE_MS, easing: SPRING },
			);
			animation.onfinish = () => end(element);
			running.set(element, { animation, from });
			if (isCarried) element.style.zIndex = "1";
			list.setAttribute(GLIDING, "");
		};

		let frame = 0;
		/** Until this change is drawn, so the browser doesn't scroll for it as well. */
		const stopAnchoring = () => {
			list.style.setProperty("overflow-anchor", "none");
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => {
				frame = requestAnimationFrame(() => {
					list.style.removeProperty("overflow-anchor");
				});
			});
		};

		/**
		 * Scrolls with a change above the view, unless the browser already has.
		 * How far that was, or null when something else scrolled.
		 */
		const keepInPlace = (after: Place<HTMLElement>[], offset: number) => {
			const most = Math.max(scroller.scrollHeight - scroller.clientHeight, 0);
			const isStill =
				Math.abs(scroller.scrollTop - Math.min(scrolled, most)) <= 1;
			if (scrolled <= 0) return isStill ? 0 : null;
			stopAnchoring();
			const viewTop = scrolled - offset;
			const held = heldScroll(
				places,
				new Map(after.map((place) => [place.element, place])),
				({ top, height }) =>
					top + height > viewTop && top < viewTop + scroller.clientHeight,
			);
			const target = Math.min(Math.max(scrolled + held, 0), most);
			const isHeld = Math.abs(scroller.scrollTop - target) <= 1;
			if (!isStill && !isHeld) return null;
			// Even writing the same number would stop a smooth scroll.
			if (!isHeld) scroller.scrollTop = target;
			return scroller.scrollTop - scrolled;
		};

		const onChange = () => {
			const before = places;
			const after = readPlaces(list);
			const offset =
				list.getBoundingClientRect().top -
				scroller.getBoundingClientRect().top +
				scroller.scrollTop;
			const now = performance.now();
			const isMovedByHand =
				drag.current.isDragging ||
				now - drag.current.endedAt < DROP_MS ||
				now - scrolledAt < SCROLLING_MS;
			const scrolledBy =
				isMovedByHand || before.length === 0
					? null
					: keepInPlace(after, offset);
			if (scrolledBy === null) {
				endAll();
				remember();
				return;
			}
			if (!reducesMotion()) {
				const { glides, arrivals, settled } = planGlides({
					before,
					after,
					lagOf,
					scrolledBy,
					viewTop: scroller.scrollTop - offset,
					viewHeight: scroller.clientHeight,
				});
				for (const { element } of before)
					if (!element.isConnected) end(element);
				for (const element of settled) end(element);
				for (const { element, from, isCarried } of glides) {
					end(element);
					glide(element, from, isCarried);
				}
				for (const element of arrivals) {
					element.animate([{ offset: 0, opacity: 0 }], {
						duration: FADE_MS,
						delay: clearsAfter(element.offsetHeight),
						easing: "ease-out",
						fill: "backwards",
					});
				}
			}
			places = after;
			scrolled = scroller.scrollTop;
		};

		remember();
		const changes = new MutationObserver(onChange);
		changes.observe(list, { childList: true, subtree: true });
		const sizes = new ResizeObserver(remember);
		sizes.observe(list);
		scroller.addEventListener("scroll", onScroll, { passive: true });
		return () => {
			changes.disconnect();
			sizes.disconnect();
			scroller.removeEventListener("scroll", onScroll);
			cancelAnimationFrame(frame);
			endAll();
		};
	}, [listRef]);
}
