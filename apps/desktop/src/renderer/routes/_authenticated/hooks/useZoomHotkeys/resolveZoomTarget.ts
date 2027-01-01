import { zoomablePageFrames } from "renderer/routes/_authenticated/_dashboard/fleet/utils/pageFrameZoom";
import type { ZoomDirection } from "./stepTerminalFontSize";

type ZoomTarget =
	| { kind: "terminal" }
	| { kind: "browser"; paneId: string }
	| { kind: "page"; zoom: (direction: ZoomDirection) => void }
	| { kind: "app" };

/**
 * What a zoom shortcut acts on, from keyboard focus: a browser pane's page
 * (its keystroke is forwarded while the page keeps focus), xterm's hidden
 * textarea for a terminal, a private page's frame, anything else the whole app.
 */
export function resolveZoomTarget(
	active: Element | null,
	focusedBrowserPaneId: string | null,
): ZoomTarget {
	if (focusedBrowserPaneId) {
		return { kind: "browser", paneId: focusedBrowserPaneId };
	}
	if (active?.classList.contains("xterm-helper-textarea")) {
		return { kind: "terminal" };
	}
	const zoom = active && zoomablePageFrames.get(active);
	return zoom ? { kind: "page", zoom } : { kind: "app" };
}
