// Fleet: see fleet-pages.ts. This file only ties it to Electron.
import { app } from "electron";
import log from "electron-log/main";
import { FleetPages, type PageOwner } from "./fleet-pages";

/** An unpackaged app may use another command and store; a released one never. */
function checkOptions() {
	if (app.isPackaged) return {};
	const { FLEET_PAGES_SERVICE, FLEET_PAGES_HOME, FLEET_PAGES_SETTINGS } =
		process.env;
	return {
		command: FLEET_PAGES_SERVICE,
		settingsPath: FLEET_PAGES_SETTINGS,
		...(FLEET_PAGES_HOME && { env: { FLEET_PAGES_HOME } }),
	};
}

export const fleetPages = new FleetPages({
	...checkOptions(),
	log: (line) => log.info(line),
});

const watched = new WeakSet<Electron.WebContents>();

/** The window as a view's owner. Its views end when it reloads or closes. */
export function pageOwner(contents: Electron.WebContents): PageOwner {
	const { id } = contents;
	if (!watched.has(contents)) {
		watched.add(contents);
		const release = () => fleetPages.releaseOwner(id);
		contents.once("destroyed", release);
		contents.on("render-process-gone", release);
		contents.on("did-start-navigation", (details) => {
			if (details.isMainFrame && !details.isSameDocument) release();
		});
	}
	return {
		id,
		url: contents.getURL(),
		frames: () =>
			contents.isDestroyed() ? [] : contents.mainFrame.framesInSubtree,
	};
}

type FrameNavigation = Pick<
	Electron.Event<Electron.WebContentsWillFrameNavigateEventParams>,
	"frame" | "url" | "isMainFrame"
>;

/** Whether a frame's move or redirect would take a private page elsewhere. */
export function leavesFleetPage(
	contents: Electron.WebContents,
	{ frame, url, isMainFrame }: FrameNavigation,
): boolean {
	if (isMainFrame) return false;
	const frames: string[] = [];
	for (let at = frame; at?.parent; at = at.parent) frames.push(at.url);
	return !fleetPages.allowsNavigation(contents.id, frames, url);
}
