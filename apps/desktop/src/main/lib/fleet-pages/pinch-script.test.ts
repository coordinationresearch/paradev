import { describe, expect, test } from "bun:test";
import { runInNewContext } from "node:vm";
import {
	FLEET_PAGE_CHANNEL,
	type FleetPageMessage,
} from "shared/types/fleet-pages";
import { PINCH_SCRIPT } from "./pinch-script";

/** Runs the script in a page's frame: `fire` is what happens there, `sent` what it says. */
function inFrame() {
	const on: [string, (event: unknown) => void][] = [];
	const sent: FleetPageMessage[] = [];
	const parent = {
		postMessage: (message: FleetPageMessage) => sent.push(message),
	};
	const frame = {
		parent,
		scrollX: 0,
		scrollY: 640,
		innerWidth: 800,
		innerHeight: 600,
		addEventListener: (type: string, listener: (event: unknown) => void) =>
			on.push([type, listener]),
	};
	runInNewContext(PINCH_SCRIPT, frame);
	const fire = (type: string, event: object) => {
		for (const [t, listener] of on) if (t === type) listener(event);
	};
	const scale = () => sent.at(-1)?.viewport.scale;
	return { parent, sent, fire, scale };
}

describe("pinch", () => {
	test("a pinch tells the pane, and only the pane can undo it", () => {
		const { parent, sent, fire, scale } = inFrame();
		fire("wheel", {
			ctrlKey: true,
			deltaMode: 0,
			deltaY: -Math.log(2) / 0.01,
			clientX: 200,
			clientY: 150,
			preventDefault: () => {},
		});
		expect(sent).toContainEqual({
			channel: FLEET_PAGE_CHANNEL,
			type: "pinch",
			viewport: { scale: 2, x: 200, y: 150, width: 800, height: 600 },
		});
		const data = { channel: FLEET_PAGE_CHANNEL, type: "reset-pinch" };
		fire("message", { source: {}, data });
		expect(scale()).toBe(2);
		fire("message", { source: parent, data });
		expect(scale()).toBe(1);
	});
});
