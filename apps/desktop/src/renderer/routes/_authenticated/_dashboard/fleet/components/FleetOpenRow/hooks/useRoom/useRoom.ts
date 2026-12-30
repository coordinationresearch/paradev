import { type RefObject, useLayoutEffect, useState } from "react";

/** Between the row and what opens over it. */
const GAP = 4;
/** One line of the list. What opens never gets shorter, however short the pane is. */
const LINE = 28;

export interface Room {
	/** What fits between the row and the top of its pane. */
	above: number;
	/** The row's own width, and what is at its right in the pane. */
	width: number;
	right: number;
}

/**
 * The room around the row in its pane, while something opens over it. A pane
 * lies right under another one, whose message box and answers must stay in view.
 * Null before there is a layout.
 */
export function useRoom(
	isOpen: boolean,
	rowRef: RefObject<HTMLElement | null>,
	findPane: () => Element | null | undefined,
): Room | null {
	const [room, setRoom] = useState<Room | null>(null);
	const measure = () => {
		const pane = findPane()?.getBoundingClientRect();
		const row = rowRef.current?.getBoundingClientRect();
		if (!pane?.height || !row) return;
		const next = {
			above: Math.max(LINE, Math.floor(row.top - pane.top - GAP)),
			width: row.width,
			right: Math.max(0, pane.right - row.right),
		};
		setRoom((room) =>
			room?.above === next.above &&
			room.width === next.width &&
			room.right === next.right
				? room
				: next,
		);
	};
	// biome-ignore lint/correctness/useExhaustiveDependencies: it measures the pane it finds as something opens.
	useLayoutEffect(() => {
		if (!isOpen) return;
		measure();
		const sizes = new ResizeObserver(measure);
		for (const box of [findPane(), rowRef.current]) {
			if (box) sizes.observe(box);
		}
		return () => sizes.disconnect();
	}, [isOpen]);
	return room;
}
