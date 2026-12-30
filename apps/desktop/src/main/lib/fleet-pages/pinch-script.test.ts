import { describe, expect, test } from "bun:test";
import { runInNewContext } from "node:vm";
import {
	FLEET_PAGE_CHANNEL,
	type FleetPageMessage,
} from "shared/types/fleet-pages";
import { PINCH_SCRIPT } from "./pinch-script";

/** Runs the script in a page's frame: `fire` is what happens there, `sent` what it says. */
function inFrame(ownTop = "0px", elements: object[] = []) {
	const on: [string, (event: unknown) => void][] = [];
	const sent: FleetPageMessage[] = [];
	const parent = {
		postMessage: (message: FleetPageMessage) => sent.push(message),
	};
	const root = new Map<string, string>();
	const frame = {
		parent,
		document: {
			documentElement: {
				style: {
					setProperty: (name: string, value: string) => root.set(name, value),
				},
			},
			body: { querySelectorAll: () => elements },
		},
		getComputedStyle: (element: { computed?: object }) =>
			element.computed ?? { paddingTop: ownTop, scrollPaddingTop: "auto" },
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
	const scale = () => {
		const pinch = sent.findLast((message) => message.type === "pinch");
		return pinch?.type === "pinch" ? pinch.viewport.scale : undefined;
	};
	return { parent, sent, fire, scale, root };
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

test("the pane alone sets how much of the page's top stays clear", () => {
	const { parent, sent, fire, root } = inFrame();
	expect(sent).toContainEqual({ channel: FLEET_PAGE_CHANNEL, type: "ready" });
	const data = { channel: FLEET_PAGE_CHANNEL, type: "top-inset", px: 34 };
	fire("message", { source: {}, data });
	expect(root.size).toBe(0);
	fire("message", { source: parent, data });
	expect(root.get("padding-top")).toBe("34px");
	expect(sent.at(-1)).toEqual({
		channel: FLEET_PAGE_CHANNEL,
		type: "top-inset",
		px: 34,
	});
});

test("a page keeps its own space at the top, below what the pane covers", () => {
	const { parent, fire, root } = inFrame("24px");
	for (const px of [34, 0, 34]) {
		fire("message", {
			source: parent,
			data: { channel: FLEET_PAGE_CHANNEL, type: "top-inset", px },
		});
		expect(root.get("padding-top")).toBe(`${24 + px}px`);
	}
	expect(root.get("scroll-padding-top")).toBe("34px");
});

test("a bar stuck to the top moves down, and a layer over the whole page pads itself", () => {
	const fixed = (offsetHeight: number, childElementCount: number) => {
		const style = new Map<string, string>();
		return {
			offsetHeight,
			childElementCount,
			computed: { position: "fixed", top: "0px", paddingTop: "8px" },
			style: {
				setProperty: (name: string, value: string) => style.set(name, value),
			},
			set: style,
		};
	};
	const [bar, layer, backdrop] = [fixed(40, 1), fixed(600, 2), fixed(600, 0)];
	const { parent, fire } = inFrame("0px", [bar, layer, backdrop]);
	fire("message", {
		source: parent,
		data: { channel: FLEET_PAGE_CHANNEL, type: "top-inset", px: 34 },
	});
	expect(bar.set.get("top")).toBe("34px");
	expect(layer.set.get("padding-top")).toBe("42px");
	expect(layer.set.has("top")).toBe(false);
	expect(backdrop.set.size).toBe(0);
});

test("using the page says so at most once a second", () => {
	const { sent, fire } = inFrame();
	const touches = () => sent.filter(({ type }) => type === "touched").length;
	fire("keydown", {});
	fire("pointerdown", {});
	expect(touches()).toBe(1);
});
