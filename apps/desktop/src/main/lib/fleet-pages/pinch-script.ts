import { PAGE_PINCH_ZOOM_RUNTIME_SOURCE } from "@superset/shared/page-zoom";
import { FLEET_PAGE_CHANNEL } from "shared/types/fleet-pages";

/**
 * The app's own code, run in a page's frame each time it loads; the page's own
 * scripts stay blocked. A pinch there becomes a message to the pane, which
 * scales the frame. The messages hold only numbers, so any window may read them.
 */
export const PINCH_SCRIPT = `(() => {
	const channel = ${JSON.stringify(FLEET_PAGE_CHANNEL)};
	const pinch = (${PAGE_PINCH_ZOOM_RUNTIME_SOURCE})((viewport) =>
		parent.postMessage({ channel, type: "pinch", viewport }, "*"),
	);
	addEventListener("message", ({ source, data }) => {
		if (source !== parent || data?.channel !== channel) return;
		if (data.type === "reset-pinch") pinch.reset();
	});
	pinch.enable();
})();`;
