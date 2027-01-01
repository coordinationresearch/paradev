import { describe, expect, it } from "bun:test";
import { zoomablePageFrames } from "renderer/routes/_authenticated/_dashboard/fleet/utils/pageFrameZoom";
import { resolveZoomTarget } from "./resolveZoomTarget";

const el = (className = "") =>
	({ classList: { contains: (c: string) => className === c } }) as Element;

describe("resolveZoomTarget", () => {
	it("targets the terminal when xterm's textarea has focus", () => {
		expect(resolveZoomTarget(el("xterm-helper-textarea"), null)).toEqual({
			kind: "terminal",
		});
	});

	it("targets a focused browser pane ahead of the terminal the document still marks", () => {
		expect(resolveZoomTarget(el("xterm-helper-textarea"), "pane-1")).toEqual({
			kind: "browser",
			paneId: "pane-1",
		});
	});

	it("targets the private page whose frame has focus", () => {
		const frame = el();
		const zoom = () => {};
		zoomablePageFrames.set(frame, zoom);
		expect(resolveZoomTarget(frame, null)).toEqual({ kind: "page", zoom });
	});

	it("falls back to the app for any other focus, or none", () => {
		expect(resolveZoomTarget(el("some-input"), null)).toEqual({ kind: "app" });
		expect(resolveZoomTarget(null, null)).toEqual({ kind: "app" });
	});
});
