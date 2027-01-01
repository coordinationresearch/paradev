// Fleet: see fleet-pages.ts. This file only ties it to Electron.
import { join } from "node:path";
import { app, nativeImage } from "electron";
import log from "electron-log/main";
import { SUPERSET_HOME_DIR } from "../app-environment";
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

const PICTURE_WIDTH = 640;
/** nativeImage reads PNG and JPEG. Another kind goes on as it is, if it's small. */
const MAX_AS_IS = 1024 * 1024;

function shrink(bytes: Buffer, type: string): string | null {
	const image = nativeImage.createFromBuffer(bytes);
	if (image.isEmpty()) {
		return bytes.length > MAX_AS_IS
			? null
			: `data:${type};base64,${bytes.toString("base64")}`;
	}
	const small =
		image.getSize().width > PICTURE_WIDTH
			? image.resize({ width: PICTURE_WIDTH, quality: "good" })
			: image;
	return `data:image/jpeg;base64,${small.toJPEG(82).toString("base64")}`;
}

export const fleetPages = new FleetPages({
	...checkOptions(),
	sentPath: join(SUPERSET_HOME_DIR, "fleet-page-sends.json"),
	log: (line) => log.info(line),
	shrink,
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
