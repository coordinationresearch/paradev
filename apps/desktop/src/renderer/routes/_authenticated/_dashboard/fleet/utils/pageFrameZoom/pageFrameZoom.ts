import { BROWSER_ZOOM } from "shared/constants";

export type PageZoomDirection = "in" | "out" | "reset";

/** The next page zoom, in the steps and limits a browser pane has. */
export function stepPageZoom(from: number, direction: PageZoomDirection) {
	if (direction === "reset") return 1;
	const { min, max, step } = BROWSER_ZOOM;
	const next = from + (direction === "in" ? step : -step);
	return Math.min(max, Math.max(min, Math.round(next * 100) / 100));
}

/** Each private page's frame on screen, with what zooms it. */
export const zoomablePageFrames = new WeakMap<
	Element,
	(direction: PageZoomDirection) => void
>();
