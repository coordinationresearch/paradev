import { FLEET_PAGE_CHANNEL } from "shared/types/fleet-pages";
import { GLASS_SCRIPT } from "../fleet-pages/glass-script";

const PAGE_HOST =
	/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.frame\.supersetusercontent\.com$/;

const START = JSON.stringify({ channel: FLEET_PAGE_CHANNEL, type: "ready" });

/** It starts over as the page leaves: what comes next may have no script. */
const SCRIPT = `${GLASS_SCRIPT}
parent.postMessage(${START}, "*");
addEventListener("pagehide", () => parent.postMessage(${START}, "*"));`;

/** Each cloud page has an origin of its own, named by its id (`pageOrigin`). */
export function isCloudPage(url: string): boolean {
	if (!URL.canParse(url)) return false;
	const { protocol, host } = new URL(url);
	return protocol === "https:" && PAGE_HOST.test(host);
}

interface PageFrame {
	parent: unknown;
	once(event: "dom-ready", listener: () => void): unknown;
	executeJavaScript(code: string): Promise<unknown>;
}

interface PageWindow {
	mainFrame: unknown;
	on(
		event: "did-frame-navigate",
		listener: (
			event: unknown,
			url: string,
			httpResponseCode: number,
			httpStatusText: string,
			isMainFrame: boolean,
			frameProcessId: number,
			frameRoutingId: number,
		) => void,
	): unknown;
}

/** Lets a cloud page in this window give up its ground, as a private page does. */
export function clearsCloudPages(
	contents: PageWindow,
	frameOf: (processId: number, routingId: number) => PageFrame | undefined,
): void {
	contents.on(
		"did-frame-navigate",
		(_event, url, _code, _text, isMainFrame, processId, routingId) => {
			if (isMainFrame || !isCloudPage(url)) return;
			const frame = frameOf(processId, routingId);
			if (!frame || frame.parent !== contents.mainFrame) return;
			frame.once("dom-ready", () => {
				// It fails only when the frame is gone, or on its way to another page.
				frame.executeJavaScript(SCRIPT).catch(() => {});
			});
		},
	);
}
