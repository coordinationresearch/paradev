import { type RefObject, useEffect } from "react";
import {
	clearsAfter,
	reducesMotion,
	SLIDE_MS,
	SPRING,
	slidBy,
} from "../../../../utils/rowSlide";

const FADE_MS = 220;

export const rowsIn = (content: Element) =>
	[...content.children].filter(
		(child): child is HTMLElement =>
			child instanceof HTMLElement && child.dataset.messageId !== undefined,
	);

/** Marks the place after the last row for the answers the user can send. */
export const DRAFT_SLOT = "data-chat-draft-slot";

/**
 * At the end of the chat, a new row fades in and the rows before it slide up to make room. They do the same for the user's
 * Drafts, and slide back when the user types. A Draft the user sent is already where its message comes, so that one doesn't fade.
 */
export function useThreadSlide(rootRef: RefObject<HTMLElement | null>) {
	useEffect(() => {
		const viewport = rootRef.current?.querySelector("[data-chat-viewport]");
		const content = viewport?.querySelector<HTMLElement>("[role='log']");
		if (!viewport || !content) return;

		const slot = content.querySelector(`[${DRAFT_SLOT}]`);
		let tops = new Map<HTMLElement, number>();
		let drafts: Element | null = null;
		let wasAtEnd = true;
		const left = () =>
			viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop;
		let scrolled = 0;
		const remember = () => {
			tops = new Map(rowsIn(content).map((row) => [row, row.offsetTop]));
			scrolled = viewport.scrollTop;
			drafts = slot?.firstElementChild ?? null;
			wasAtEnd = left() <= 2;
		};
		const onScroll = () => {
			scrolled = viewport.scrollTop;
			wasAtEnd = left() <= 2;
		};
		const slides = new Set<Animation>();
		const fadeIn = (element: Element, delay: number) =>
			element.animate([{ opacity: 0 }, { opacity: 1 }], {
				duration: FADE_MS,
				delay,
				easing: "ease-out",
				fill: "backwards",
			});

		const slide = () => {
			const rows = rowsIn(content);
			const first = rows[0];
			const newDrafts = slot?.firstElementChild ?? null;
			// The scroller follows them a frame late.
			if (newDrafts && !drafts && wasAtEnd) {
				viewport.scrollTop = viewport.scrollHeight;
			}
			if (left() > 2 || !first || !tops.has(first) || reducesMotion()) return;
			const movedBy = (row: HTMLElement) =>
				(tops.get(row) ?? 0) - scrolled - (row.offsetTop - viewport.scrollTop);
			const crossedBy = (index: number, from: number) => {
				const next = rows.slice(index + 1).find((row) => tops.has(row));
				return next ? from - slidBy(next) - movedBy(next) : 0;
			};
			const isDraftSent = drafts !== null && newDrafts === null;
			let offset = 0;
			for (const [index, row] of rows.entries()) {
				if (!tops.has(row)) {
					if (!isDraftSent) {
						fadeIn(row, clearsAfter(crossedBy(index, offset)));
					}
				} else {
					offset = slidBy(row) + movedBy(row);
					if (Math.abs(offset) > viewport.clientHeight) offset = 0;
				}
				if (Math.abs(offset) < 1) continue;
				const animation = row.animate(
					[{ transform: `translateY(${offset}px)` }, { transform: "none" }],
					{ duration: SLIDE_MS, easing: SPRING },
				);
				// A row under its place would make the chat longer.
				content.style.overflowY = "clip";
				slides.add(animation);
				animation.onfinish = () => {
					slides.delete(animation);
					if (slides.size === 0) content.style.overflowY = "";
				};
			}
			if (newDrafts && !drafts) fadeIn(newDrafts, clearsAfter(offset));
		};

		remember();
		const mutations = new MutationObserver(() => {
			slide();
			remember();
		});
		mutations.observe(content, { childList: true });
		if (slot) mutations.observe(slot, { childList: true });
		const sizes = new ResizeObserver(remember);
		sizes.observe(content);
		viewport.addEventListener("scroll", onScroll, { passive: true });
		return () => {
			mutations.disconnect();
			sizes.disconnect();
			viewport.removeEventListener("scroll", onScroll);
			for (const animation of slides) animation.cancel();
			content.style.overflowY = "";
		};
	}, [rootRef]);
}
