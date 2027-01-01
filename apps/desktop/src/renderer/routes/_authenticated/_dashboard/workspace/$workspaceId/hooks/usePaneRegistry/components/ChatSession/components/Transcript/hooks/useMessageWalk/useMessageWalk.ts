import {
	type FocusEvent,
	type KeyboardEvent,
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { bandScrollTop, pageWithin } from "../../utils/bandScrollTop";
import { rowElement } from "../../utils/rowElement";
import { nextOwn, type WalkStop } from "../../utils/walkStops";
import { useRowGlide } from "./hooks/useRowGlide";

const COPY = "button[data-chat-copy]";
/** A reply that ends on a card has its Copy there, and nothing in the row under it. */
const CARD_COPY = `[data-stage-card] ${COPY}`;
const EDIT = "button[data-edit-message]";
const FOLD = "button[aria-expanded]";
/** How much of a message shows when ↑ from the box may start at it. */
const IN_SIGHT_PX = 24;

type Direction = 1 | -1;
type Walked = { key: string; direction: Direction };

/** What of the chat shows, without what covers its top and bottom. */
function sightOf(viewport: HTMLElement, content: Element | null) {
	const box = viewport.getBoundingClientRect();
	const covered = content
		? Number.parseFloat(getComputedStyle(content, "::after").height) || 0
		: 0;
	const inset =
		Number.parseFloat(getComputedStyle(viewport).scrollPaddingTop) || 0;
	return { top: box.top + inset, bottom: box.bottom - covered };
}

/**
 * ↑ and ↓ over the chat's rows, as the app's Chats have them: ↑ from the message
 * box lands on the newest one, ⇧ with either goes by the user's own messages, and ↓
 * past the newest goes back to the box.
 */
export function useMessageWalk({
	stops,
	viewport,
	awayFromEnd,
	onLeave,
	scrollToEnd,
}: {
	stops: readonly WalkStop[];
	viewport: HTMLElement | null;
	awayFromEnd: () => boolean;
	/** Puts the keyboard back in the box, with the words of the user's message when the user takes them along. */
	onLeave: ((words?: string) => void) | undefined;
	scrollToEnd: () => void;
}) {
	const [walked, setWalked] = useState<Walked | null>(null);
	const rowRef = useRef<HTMLElement | null>(null);
	const { heading, glide, stop } = useRowGlide(viewport);

	const placeOf = useCallback(
		(row: HTMLElement, direction: Direction) => {
			if (!viewport) return null;
			const sight = sightOf(viewport, row.parentElement);
			const at = row.getBoundingClientRect();
			const from = viewport.scrollTop - sight.top;
			return {
				top: at.top + from,
				bottom: at.bottom + from,
				view: sight.bottom - sight.top,
				scrollTop: heading() ?? viewport.scrollTop,
				max: viewport.scrollHeight - viewport.clientHeight,
				direction,
			};
		},
		[viewport, heading],
	);

	const leaveRef = useRef(onLeave);
	useEffect(() => {
		leaveRef.current = onLeave;
	}, [onLeave]);
	// The chat can go while the user is in it: a first message that couldn't be sent.
	// Before the next effect, whose cleanup forgets the row.
	useLayoutEffect(
		() => () => {
			if (!rowRef.current?.contains(document.activeElement)) return;
			queueMicrotask(() => {
				if (document.activeElement === document.body) leaveRef.current?.();
			});
		},
		[],
	);

	useLayoutEffect(() => {
		const row =
			walked && viewport
				? viewport.querySelector<HTMLElement>(
						`[data-window-row-key="${CSS.escape(walked.key)}"]`,
					)
				: null;
		if (!row || !walked) return;
		rowRef.current = row;
		row.tabIndex = -1;
		row.dataset.walked = "";
		row.focus({ preventScroll: true });
		const place = placeOf(row, walked.direction);
		if (place) glide(row, bandScrollTop(place) ?? place.scrollTop);
		return () => {
			row.removeAttribute("tabindex");
			delete row.dataset.walked;
			if (rowRef.current === row) rowRef.current = null;
		};
	}, [walked, viewport, placeOf, glide]);

	const at = walked ? stops.findIndex(({ key }) => key === walked.key) : -1;
	const isGone = walked !== null && at < 0;
	useEffect(() => {
		if (!isGone) return;
		setWalked(null);
		const focused = document.activeElement;
		if (focused === document.body || rowRef.current?.contains(focused))
			onLeave?.();
	}, [isGone, onLeave]);

	const land = (index: number, direction: Direction) => {
		const stop = stops[index];
		if (!stop) return false;
		setWalked({ key: stop.key, direction });
		return true;
	};

	const leave = (words?: string) => {
		stop();
		// The walk stopped the chat from following its end.
		if (!awayFromEnd()) scrollToEnd();
		onLeave?.(words);
	};

	const step = (direction: Direction, byOwn: boolean) => {
		const row = rowRef.current;
		if (row && !byOwn) {
			const place = placeOf(row, direction);
			const to = place && pageWithin(place);
			if (typeof to === "number") return glide(row, to);
		}
		const next = byOwn ? nextOwn(stops, at, direction) : at + direction;
		if (land(next, direction)) return;
		// The top of the chat, where an older page loads.
		if (direction < 0) {
			if (at > 0 && land(0, direction)) return;
			if (row) glide(row, 0);
			return;
		}
		stop();
		scrollToEnd();
		onLeave?.();
	};

	/** The lowest message that shows, when the user has scrolled up from the end. */
	const lastInSight = () => {
		if (!viewport || !awayFromEnd()) return stops.length - 1;
		return stops.findLastIndex(({ messageId }) => {
			const row = rowElement(viewport, messageId);
			if (!row) return false;
			const { bottom } = sightOf(viewport, row.parentElement);
			return row.getBoundingClientRect().top < bottom - IN_SIGHT_PX;
		});
	};

	/** ↑ from the box, or ⇧↑ with `byOwn`. False when there is nothing to go to. */
	const enter = ({ byOwn = false }: { byOwn?: boolean } = {}): boolean => {
		if (!viewport || !onLeave) return false;
		const from = lastInSight();
		const index = byOwn ? nextOwn(stops, from + 1, -1) : from;
		if (!stops[index]) return false;
		// The scroller follows the end until it hears the user scroll.
		viewport.dispatchEvent(new WheelEvent("wheel", { bubbles: true }));
		return land(index, -1);
	};

	const press = (button: HTMLElement | null | undefined): boolean => {
		button?.click();
		return Boolean(button);
	};

	const act = (event: KeyboardEvent, row: HTMLElement): boolean => {
		const stop = stops[at];
		if (!stop || !viewport) return false;
		const { key, shiftKey, metaKey, repeat } = event;
		const copy = () =>
			stop.copyId !== undefined &&
			press(
				rowElement(viewport, stop.copyId)?.querySelector<HTMLElement>(COPY) ??
					rowElement(viewport, stop.messageId)?.querySelector<HTMLElement>(
						CARD_COPY,
					),
			);
		if (metaKey) {
			if (key === "v") leave();
			return key === "c" && window.getSelection()?.isCollapsed !== false
				? copy()
				: false;
		}
		switch (key) {
			case "ArrowUp":
			case "ArrowDown":
				step(key === "ArrowUp" ? -1 : 1, shiftKey);
				return true;
			case "Escape":
				leave();
				return true;
			case "Enter":
			case " ":
				if (stop.folds) {
					if (!repeat) press(row.querySelector<HTMLElement>(FOLD));
					return true;
				}
				if (key === " ") return false;
				if (!repeat) leave();
				return true;
			case "c":
				if (copy()) return true;
				break;
			case "e":
				if (press(row.querySelector<HTMLElement>(EDIT))) return true;
				if (stop.words !== undefined) {
					if (stop.words) leave(stop.words);
					return true;
				}
		}
		// The browser types it where the keyboard is by then.
		if (key.length === 1) leave();
		return false;
	};

	const onKeyDown = (event: KeyboardEvent<HTMLElement>): boolean => {
		const row = rowRef.current;
		if (!row || event.target !== row || event.defaultPrevented) return false;
		if (event.ctrlKey || event.altKey || event.nativeEvent.isComposing)
			return false;
		if (!act(event, row)) return false;
		event.preventDefault();
		event.stopPropagation();
		return true;
	};

	const onBlur = ({ target, relatedTarget }: FocusEvent<HTMLElement>) => {
		const row = rowRef.current;
		// It keeps the focus while another app has the keyboard.
		if (!row?.contains(target) || document.activeElement === target) return;
		stop();
		if (!row.contains(relatedTarget)) setWalked(null);
	};

	return {
		walkedKey: isGone ? null : (walked?.key ?? null),
		/** Drawn while the user is on its message, so C finds its button. */
		copyId: stops[at]?.copyId ?? null,
		enter,
		onKeyDown,
		onBlur,
	};
}
