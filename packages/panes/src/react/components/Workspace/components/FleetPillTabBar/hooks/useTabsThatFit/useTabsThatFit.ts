import { type RefObject, useLayoutEffect, useState } from "react";
import { tabsThatFit } from "../../utils/tabsThatFit";

/** The pill's own border and padding, and the strip beside it that drags the window. */
const AROUND_TABS = 12;

/**
 * The tabs a row has no room for. They stay in the page, out of sight, so their
 * widths are known when the row grows.
 */
export function useTabsThatFit({
	rowRef,
	trackRef,
	menuRef,
	tabIds,
	activeTabId,
	enabled,
}: {
	rowRef: RefObject<HTMLElement | null>;
	trackRef: RefObject<HTMLElement | null>;
	menuRef: RefObject<HTMLElement | null>;
	tabIds: string;
	activeTabId: string | null;
	enabled: boolean;
}): ReadonlySet<string> {
	const [folded, setFolded] = useState("");
	useLayoutEffect(() => {
		const row = rowRef.current;
		const track = trackRef.current;
		const menu = menuRef.current;
		if (!enabled || !row || !track || !menu) {
			setFolded("");
			return;
		}
		const ids = tabIds.split(" ");
		const slots = [
			...track.querySelectorAll<HTMLElement>(":scope > [data-tab-slot]"),
		];
		const measure = () => {
			// The menu starts the pill, and keeps that place while it is hidden.
			const start = menu.getBoundingClientRect().left;
			const room = row.getBoundingClientRect().right - start - AROUND_TABS;
			const shown = new Set(
				tabsThatFit(
					slots.map((slot) => slot.offsetWidth),
					activeTabId ? ids.indexOf(activeTabId) : -1,
					room,
					menu.offsetWidth,
				),
			);
			setFolded(ids.filter((_, index) => !shown.has(index)).join(" "));
		};
		measure();
		const observer = new ResizeObserver(measure);
		for (const part of [row, menu, ...slots]) observer.observe(part);
		return () => observer.disconnect();
	}, [rowRef, trackRef, menuRef, tabIds, activeTabId, enabled]);
	return new Set(folded ? folded.split(" ") : []);
}
