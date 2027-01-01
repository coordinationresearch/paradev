import { type RefObject, useLayoutEffect, useState } from "react";

/** Between the row and what opens over it. */
const GAP = 4;
/** One line of the list. What opens never gets shorter, however short the pane is. */
const LINE = 28;

export interface Room {
	/** What fits between the row and the top of its pane, and over the row itself by `drop`. */
	above: number;
	/** How far what opens comes down over the row and what is under it, to be as high as wanted. */
	drop: number;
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
	wanted = 0,
): Room | null {
	const [room, setRoom] = useState<Room | null>(null);
	const measure = () => {
		const pane = findPane()?.getBoundingClientRect();
		const row = rowRef.current?.getBoundingClientRect();
		if (!pane?.height || !row) return;
		const free = Math.floor(row.top - pane.top - GAP);
		const drop = Math.max(
			0,
			Math.min(wanted - free, Math.floor(pane.bottom - row.top)),
		);
		const next = {
			above: Math.max(LINE, free + drop),
			drop,
			width: row.width,
			right: Math.max(0, pane.right - row.right),
		};
		setRoom((room) =>
			room?.above === next.above &&
			room.drop === next.drop &&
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
		const pane = findPane();
		for (const box of [pane, rowRef.current]) {
			if (box) sizes.observe(box);
		}
		// What is under the row moves it as it grows, such as a draft in the message box.
		for (
			let box: Element | null = rowRef.current;
			box && box !== pane;
			box = box.parentElement
		) {
			for (
				let under = box.nextElementSibling;
				under;
				under = under.nextElementSibling
			)
				sizes.observe(under);
		}
		return () => sizes.disconnect();
	}, [isOpen, wanted]);
	return room;
}
