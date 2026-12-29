import { describe, expect, test } from "bun:test";
import { BROWSER_ZOOM } from "shared/constants";
import { stepPageZoom } from "./pageFrameZoom";

describe("stepPageZoom", () => {
	test("steps by a tenth, with no rounding drift", () => {
		let zoom = 1;
		for (let i = 0; i < 3; i++) zoom = stepPageZoom(zoom, "in");
		expect(zoom).toBe(1.3);
		expect(stepPageZoom(zoom, "out")).toBe(1.2);
	});

	test("stops at the limits, and reset is 100%", () => {
		expect(stepPageZoom(BROWSER_ZOOM.max, "in")).toBe(BROWSER_ZOOM.max);
		expect(stepPageZoom(BROWSER_ZOOM.min, "out")).toBe(BROWSER_ZOOM.min);
		expect(stepPageZoom(2.4, "reset")).toBe(1);
	});
});
