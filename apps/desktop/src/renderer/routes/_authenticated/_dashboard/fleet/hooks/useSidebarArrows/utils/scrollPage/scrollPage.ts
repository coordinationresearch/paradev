import type { KeyboardEvent } from "react";
import {
	FLEET_PAGE_CHANNEL,
	type FleetPageRequest,
	PAGE_SCROLL_KEYS,
	type PageScrollKey,
} from "shared/types/fleet-pages";
import { zoomablePageFrames } from "../../../../utils/pageFrameZoom";

const isScrollKey = (key: string): key is PageScrollKey =>
	PAGE_SCROLL_KEYS.some((one) => one === key);

/** Scrolls the private page in a pane that has the keyboard itself, so the app keeps its shortcuts. */
export function scrollPage(pane: Element, event: KeyboardEvent): boolean {
	const { key, metaKey, ctrlKey, altKey, shiftKey } = event;
	if (metaKey || ctrlKey || altKey || shiftKey || !isScrollKey(key)) {
		return false;
	}
	const frames = [...pane.querySelectorAll("iframe")].filter((frame) =>
		zoomablePageFrames.has(frame),
	);
	const request: FleetPageRequest = {
		channel: FLEET_PAGE_CHANNEL,
		type: "scroll",
		key,
	};
	// The frame's origin is opaque, so no address can name it.
	for (const frame of frames) frame.contentWindow?.postMessage(request, "*");
	return frames.length > 0;
}
