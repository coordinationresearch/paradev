import { afterEach, describe, expect, jest, test } from "bun:test";
import { FLEET_LIGHTS_AT } from "shared/fleet-title-bar";
import { fleetLights, inLightsCorner, watchFleetLights } from "./fleet-lights";

const FRAME = { x: 100, y: 50, width: 900, height: 600 };
const OUTSIDE = { x: 600, y: 400 };
const INSIDE = { x: 120, y: 60 };

afterEach(() => {
	jest.useRealTimers();
});

function openWindow() {
	jest.useFakeTimers();
	const listeners = new Map<string, () => void>();
	const state = {
		pointer: OUTSIDE,
		at: 0,
		isVisible: true,
		isFullScreen: false,
		calls: [] as unknown[],
	};
	watchFleetLights(
		{
			id: 7,
			isDestroyed: () => false,
			isVisible: () => state.isVisible,
			isMinimized: () => false,
			isFullScreen: () => state.isFullScreen,
			getContentBounds: () => FRAME,
			setWindowButtonVisibility: (isShown) => state.calls.push(isShown),
			setWindowButtonPosition: (at) => state.calls.push(at),
			on: (event: string, listener: () => void) =>
				listeners.set(event, listener),
		},
		() => state.pointer,
		() => state.at,
	);
	return {
		state,
		pass: (ms: number) => {
			for (let left = ms; left > 0; left -= 100) {
				state.at += 100;
				jest.advanceTimersByTime(100);
			}
		},
		send: (event: string) => listeners.get(event)?.(),
	};
}

test("the corner is the row's left end, measured from the window", () => {
	expect(inLightsCorner({ x: 100, y: 50 }, FRAME)).toBe(true);
	expect(inLightsCorner({ x: 208, y: 87 }, FRAME)).toBe(true);
	expect(inLightsCorner({ x: 209, y: 60 }, FRAME)).toBe(false);
	expect(inLightsCorner({ x: 120, y: 88 }, FRAME)).toBe(false);
	expect(inLightsCorner({ x: 99, y: 60 }, FRAME)).toBe(false);
});

describe("the lights", () => {
	test("are hidden until the pointer comes to the corner, and are placed again as they show", () => {
		const { state, pass, send } = openWindow();
		expect(state.calls).toEqual([false]);
		expect(fleetLights.isShown(7)).toBe(false);
		state.pointer = INSIDE;
		pass(100);
		expect(state.calls).toEqual([false, true, FLEET_LIGHTS_AT]);
		expect(fleetLights.isShown(7)).toBe(true);
		send("closed");
	});

	test("stay a moment after the pointer leaves", () => {
		const { state, pass, send } = openWindow();
		state.pointer = INSIDE;
		pass(100);
		state.pointer = OUTSIDE;
		pass(500);
		expect(fleetLights.isShown(7)).toBe(true);
		pass(100);
		expect(fleetLights.isShown(7)).toBe(false);
		expect(state.calls.at(-1)).toBe(false);
		send("closed");
	});

	test("are the system's in full screen, and hide again after it", () => {
		const { state, send } = openWindow();
		state.isFullScreen = true;
		send("enter-full-screen");
		expect(state.calls).toEqual([false, true]);
		expect(fleetLights.isShown(7)).toBe(false);
		state.isFullScreen = false;
		send("leave-full-screen");
		expect(state.calls).toEqual([false, true, false]);
		send("closed");
	});

	test("aren't read while the window is off screen, and are as it shows", () => {
		const { state, pass, send } = openWindow();
		state.isVisible = false;
		pass(100);
		state.pointer = INSIDE;
		pass(300);
		expect(fleetLights.isShown(7)).toBe(false);
		state.isVisible = true;
		send("show");
		expect(fleetLights.isShown(7)).toBe(true);
		send("closed");
	});
});
