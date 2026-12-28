import { type RefObject, useLayoutEffect, useState } from "react";
import { flushSync } from "react-dom";
import {
	edgeFades,
	type ListHeader,
	type PinnedHeaders,
	pinHeaders,
	readListHeaders,
	stackHeight,
} from "../../utils/pinnedHeaders";
import { FLEET_PROJECT_ROW_HEIGHT } from "../../utils/sidebarLayout";

interface FleetPins extends PinnedHeaders {
	/** The scroller's box in its parent, which the pinned groups are drawn over. */
	box: { top: number; left: number; width: number; height: number };
	/** The scroller they belong to, null before the first read. */
	scroller: HTMLElement | null;
}

const NO_PINS: FleetPins = {
	top: [],
	bottom: [],
	box: { top: 0, left: 0, width: 0, height: 0 },
	scroller: null,
};

const idsOf = (headers: ListHeader[]) =>
	headers.map((header) => header.id).join();

const isSame = (left: FleetPins, right: FleetPins) =>
	left.scroller === right.scroller &&
	left.box.top === right.box.top &&
	left.box.left === right.box.left &&
	left.box.width === right.box.width &&
	left.box.height === right.box.height &&
	idsOf(left.top) === idsOf(right.top) &&
	idsOf(left.bottom) === idsOf(right.bottom);

/**
 * The headers to pin over the scroller that holds `anchor`, read on each scroll
 * (one event a frame) and whenever the list or its frame changes size. A new
 * `layout` reads again too, since a reorder can keep the size, and so does a
 * project going quiet or waking, since a quiet one doesn't pin.
 *
 * It also pads the scroller by the pinned groups, so a row reached from the
 * keyboard stops clear of them, keeps the list's faded edges off a header about
 * to pin, and cuts the rows off where the groups start: the sidebar is glass, so
 * nothing drawn over the rows would hide them.
 */
export function useFleetPins(
	anchor: RefObject<HTMLElement | null>,
	enabled: boolean,
	layout: unknown,
): FleetPins {
	const [pins, setPins] = useState(NO_PINS);
	// biome-ignore lint/correctness/useExhaustiveDependencies: `layout` only says when to read again.
	useLayoutEffect(() => {
		const scroller = anchor.current?.parentElement;
		if (!scroller || !enabled) return;
		const { style } = scroller;

		const read = (): FleetPins => {
			const { height } = scroller.getBoundingClientRect();
			const headers = readListHeaders(scroller);
			const view = { scrollTop: scroller.scrollTop, height };
			const next = pinHeaders(headers, view, FLEET_PROJECT_ROW_HEIGHT);
			const fades = edgeFades(headers, view, scroller.scrollHeight);
			for (const [edge, key, fade] of [
				["top", "t", fades.top],
				["bottom", "b", fades.bottom],
			] as const) {
				const pad = stackHeight(next[edge]);
				style.setProperty(`scroll-padding-${edge}`, `${pad}px`);
				const fadeSize = `--fade-edge-${key}-size`;
				if (fade === null) style.removeProperty(fadeSize);
				else style.setProperty(fadeSize, `${fade}px`);
			}
			style.clipPath = `inset(${stackHeight(next.top)}px 0 ${stackHeight(next.bottom)}px)`;
			const { offsetTop, offsetLeft, offsetWidth } = scroller;
			const box = {
				top: offsetTop,
				left: offsetLeft,
				width: offsetWidth,
				height,
			};
			return { ...next, box, scroller };
		};

		let drawn = read();
		setPins(drawn);
		const update = () => {
			const next = read();
			if (isSame(drawn, next)) return;
			drawn = next;
			// In this event: a render later, a header would show both in place and pinned.
			// Chromium can still draw a fast scroll one frame ahead of its event.
			flushSync(() => setPins(next));
		};

		const sizes = new ResizeObserver(update);
		const observeSizes = () => {
			sizes.disconnect();
			sizes.observe(scroller);
			for (const child of scroller.children) sizes.observe(child);
		};
		observeSizes();
		const children = new MutationObserver(observeSizes);
		children.observe(scroller, { childList: true });
		const quiet = new MutationObserver(update);
		quiet.observe(scroller, {
			subtree: true,
			attributeFilter: ["data-fleet-quiet"],
		});
		scroller.addEventListener("scroll", update, { passive: true });
		return () => {
			sizes.disconnect();
			children.disconnect();
			quiet.disconnect();
			scroller.removeEventListener("scroll", update);
			for (const property of [
				"scroll-padding-top",
				"scroll-padding-bottom",
				"clip-path",
				"--fade-edge-t-size",
				"--fade-edge-b-size",
			])
				style.removeProperty(property);
		};
	}, [anchor, enabled, layout]);
	return enabled ? pins : NO_PINS;
}
