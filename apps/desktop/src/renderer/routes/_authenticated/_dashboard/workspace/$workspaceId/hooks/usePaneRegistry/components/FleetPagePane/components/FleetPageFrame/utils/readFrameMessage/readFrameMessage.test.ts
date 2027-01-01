import { expect, test } from "bun:test";
import { FLEET_PAGE_CHANNEL as channel } from "shared/types/fleet-pages";
import { readFrameMessage } from "./readFrameMessage";

const viewport = { scale: 2, x: 10, y: 0, width: 400, height: 300 };

test("the app's own messages pass", () => {
	for (const message of [
		{ channel, type: "pinch", viewport },
		{ channel, type: "ready" },
		{ channel, type: "top-inset", px: 34 },
		{ channel, type: "glass", isClear: true },
		{ channel, type: "touched" },
		{ channel, type: "heard" },
		{ channel, type: "acted" },
	]) {
		expect(readFrameMessage(message)).toEqual(message as never);
	}
});

test("a forged number, type or channel doesn't", () => {
	for (const message of [
		null,
		"ready",
		{ channel: "other", type: "ready" },
		{ channel, type: "send" },
		{ channel, type: "pinch" },
		{ channel, type: "pinch", viewport: { ...viewport, scale: 0.01 } },
		{ channel, type: "pinch", viewport: { ...viewport, scale: 50 } },
		{ channel, type: "pinch", viewport: { ...viewport, x: -1 } },
		{ channel, type: "pinch", viewport: { ...viewport, y: 1e300 } },
		{ channel, type: "pinch", viewport: { ...viewport, width: 1e-9 } },
		{ channel, type: "pinch", viewport: { ...viewport, height: "300" } },
		{ channel, type: "glass" },
		{ channel, type: "top-inset", px: -1 },
		{ channel, type: "top-inset", px: 5_000 },
		{ channel, type: "top-inset", px: Number.NaN },
		{ channel, type: "top-inset", px: Number.POSITIVE_INFINITY },
	]) {
		expect(readFrameMessage(message)).toBeNull();
	}
});
