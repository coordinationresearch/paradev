import { createContext, useContext, useLayoutEffect, useState } from "react";
import { useIsTabVisible } from "../useIsTabVisible";

/** What a page's header (208px), the "+" and a tab wide enough to read take. */
const HEADER_ROOM = 360;
/** The same for a header of a few icons (`headerInTabBar: "small"`). */
const SMALL_HEADER_ROOM = 280;

type HeaderInTabBar = boolean | "small" | undefined;

interface TabBarHeaderSlot {
	/** The tab bar's place for the open pane's header; null until the bar mounts. */
	element: HTMLElement | null;
	/** Whether the header fits there with the tabs still readable. */
	hasRoom: boolean;
	/** The same for a small header. */
	hasSmallRoom: boolean;
}

export const TabBarHeaderSlotContext = createContext<TabBarHeaderSlot>({
	element: null,
	hasRoom: false,
	hasSmallRoom: false,
});

/** Whether a pane's header parts are drawn in the tab bar, not in a row of their own. */
export const HeaderInTabBarContext = createContext(false);
export const useIsHeaderInTabBar = (): boolean =>
	useContext(HeaderInTabBarContext);

/** Whether a header fits in a bar `barWidth` wide, next to what its ends (`data-tab-bar-end`) take. */
export function hasHeaderRoom(
	barWidth: number,
	endWidths: number[],
	headerInTabBar: HeaderInTabBar = true,
): boolean {
	const taken = endWidths.reduce((sum, width) => sum + width, 0);
	const room = headerInTabBar === "small" ? SMALL_HEADER_ROOM : HEADER_ROOM;
	return barWidth - taken >= room;
}

/** The slot in this area's tab bar, and the ref that finds it. */
export function useTabBarHeaderSlot(): [
	TabBarHeaderSlot,
	(element: HTMLElement | null) => void,
] {
	const [element, setElement] = useState<HTMLElement | null>(null);
	const [hasRoom, setHasRoom] = useState(false);
	const [hasSmallRoom, setHasSmallRoom] = useState(false);
	useLayoutEffect(() => {
		const bar = element?.parentElement;
		if (!bar) return;
		const ends = [
			...bar.querySelectorAll<HTMLElement>(":scope > [data-tab-bar-end]"),
		];
		const measure = () => {
			const endWidths = ends.map((end) => end.offsetWidth);
			setHasRoom(hasHeaderRoom(bar.clientWidth, endWidths));
			setHasSmallRoom(hasHeaderRoom(bar.clientWidth, endWidths, "small"));
		};
		measure();
		const sizes = new ResizeObserver(measure);
		for (const observed of [bar, ...ends]) sizes.observe(observed);
		return () => sizes.disconnect();
	}, [element]);
	// Without a bar there is no room, whatever the last one had.
	const hasBar = element !== null;
	return [
		{
			element,
			hasRoom: hasBar && hasRoom,
			hasSmallRoom: hasBar && hasSmallRoom,
		},
		setElement,
	];
}

/**
 * Where a pane that shows its header in the tab bar draws it. `element` is null
 * while its tab is kept mounted but hidden, so only the open tab's header is
 * there.
 */
export function usePaneTabBarHeader(): TabBarHeaderSlot {
	const slot = useContext(TabBarHeaderSlotContext);
	const isVisible = useIsTabVisible();
	return isVisible ? slot : { ...slot, element: null };
}

/** A pane that fills its tab can do without a header row of its own; a split pane needs one to be told apart and dragged. */
export function showsHeaderInTabBar(
	definition: { headerInTabBar?: HeaderInTabBar } | undefined,
	parentDirection: "horizontal" | "vertical" | null,
	isCards: boolean,
): boolean {
	return (
		isCards && parentDirection === null && Boolean(definition?.headerInTabBar)
	);
}
