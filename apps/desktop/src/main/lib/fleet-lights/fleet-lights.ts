import { EventEmitter } from "node:events";
import type { BrowserWindow } from "electron";
import {
	FLEET_LIGHTS_AT,
	FLEET_LIGHTS_WIDTH,
	FLEET_TITLE_BAR_HEIGHT,
} from "shared/fleet-title-bar";

/**
 * Fleet: the window's close, minimize and zoom buttons show only while the
 * pointer is in the window's top-left corner.
 *
 * The corner is read from the pointer's place on screen: that part of the page
 * drags the window, and macOS gives the page no pointer moves there.
 */

/** How long they stay after the pointer leaves, so a reach for close that overshoots doesn't miss. */
const STAY_MS = 600;
const READ_MS = 100;
/** A little past the sidebar button and the row's foot. */
const CORNER = {
	width: FLEET_LIGHTS_WIDTH + 5,
	height: FLEET_TITLE_BAR_HEIGHT + 4,
};

interface Point {
	x: number;
	y: number;
}

export function inLightsCorner(pointer: Point, content: Point): boolean {
	const x = pointer.x - content.x;
	const y = pointer.y - content.y;
	return x >= 0 && x < CORNER.width && y >= 0 && y < CORNER.height;
}

type LightsWindow = Pick<
	BrowserWindow,
	| "id"
	| "isDestroyed"
	| "isVisible"
	| "isMinimized"
	| "isFullScreen"
	| "getContentBounds"
	| "setWindowButtonVisibility"
	| "setWindowButtonPosition"
> & { on(event: string, listener: () => void): unknown };

class FleetLights extends EventEmitter<{
	change: [{ windowId: number; isShown: boolean }];
}> {
	private readonly shown = new Map<number, boolean>();

	isShown(windowId: number): boolean {
		return this.shown.get(windowId) ?? false;
	}

	set(windowId: number, isShown: boolean): void {
		if (this.isShown(windowId) === isShown) return;
		this.shown.set(windowId, isShown);
		this.emit("change", { windowId, isShown });
	}

	forget(windowId: number): void {
		this.shown.delete(windowId);
	}
}

/** Whether each window's corner shows its lights, for the page's own part of the corner. */
export const fleetLights = new FleetLights();
fleetLights.setMaxListeners(0);

export function watchFleetLights(
	window: LightsWindow,
	getPointer: () => Point,
	now: () => number = Date.now,
): void {
	const { id } = window;
	let timer: ReturnType<typeof setInterval> | null = null;
	let lastInside = Number.NEGATIVE_INFINITY;
	let areButtonsShown: boolean | null = null;

	const stop = () => {
		if (timer) clearInterval(timer);
		timer = null;
	};
	const read = () => {
		if (window.isDestroyed()) {
			stop();
			return;
		}
		const at = now();
		if (!window.isVisible() || window.isMinimized()) stop();
		else if (inLightsCorner(getPointer(), window.getContentBounds()))
			lastInside = at;
		const isHovered = at - lastInside < STAY_MS;
		// In full screen macOS shows them with its menu bar.
		const wantsButtons = isHovered || window.isFullScreen();
		if (wantsButtons !== areButtonsShown) {
			areButtonsShown = wantsButtons;
			window.setWindowButtonVisibility(wantsButtons);
			// AppKit lays buttons that come back out by its own rule.
			if (wantsButtons && !window.isFullScreen())
				window.setWindowButtonPosition(FLEET_LIGHTS_AT);
		}
		fleetLights.set(id, isHovered);
	};
	const start = () => {
		timer ??= setInterval(read, READ_MS);
		read();
	};

	start();
	// The timer stops once the window is off screen. The Mac also sends "hide"
	// when another window covers this one, so that event can't stop it.
	for (const event of ["show", "focus", "restore"]) window.on(event, start);
	// AppKit resets the buttons on both of these.
	for (const event of ["enter-full-screen", "leave-full-screen"])
		window.on(event, () => {
			areButtonsShown = null;
			start();
		});
	window.on("closed", () => {
		stop();
		fleetLights.forget(id);
	});
}
