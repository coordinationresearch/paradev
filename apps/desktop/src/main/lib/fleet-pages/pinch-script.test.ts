import { describe, expect, test } from "bun:test";
import { runInNewContext } from "node:vm";
import {
	FLEET_PAGE_CHANNEL,
	type FleetPageMessage,
} from "shared/types/fleet-pages";
import { PINCH_SCRIPT } from "./pinch-script";

/** Runs the script in a page's frame: `fire` is what happens there, `sent` what it says. */
function inFrame(ownTop = "0px", elements: object[] = [], height = 2_000) {
	const on: [string, (event: unknown) => void][] = [];
	const sent: FleetPageMessage[] = [];
	const parent = {
		postMessage: (message: FleetPageMessage) => sent.push(message),
	};
	const root = new Map<string, string>();
	const scrolled: number[] = [];
	const frame = {
		parent,
		document: {
			documentElement: {
				scrollHeight: height,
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
		window: { scrollBy: ({ top }: { top: number }) => scrolled.push(top) },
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
	return { parent, sent, fire, scale, root, scrolled };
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

test("only the pane's keys scroll the page", () => {
	const { parent, fire, scrolled } = inFrame();
	const press = (key: string, source: unknown = parent) =>
		fire("message", {
			source,
			data: { channel: FLEET_PAGE_CHANNEL, type: "scroll", key },
		});
	press("ArrowDown", {});
	press("a");
	expect(scrolled).toEqual([]);
	for (const key of ["ArrowDown", "PageUp", "End"]) press(key);
	expect(scrolled).toEqual([40, -525, 2_000]);
});

test("the keys scroll the list inside a page that doesn't scroll itself", () => {
	const inner: number[] = [];
	const list = {
		computed: { overflowY: "auto" },
		scrollHeight: 3_000,
		clientHeight: 400,
		clientWidth: 300,
		checkVisibility: () => true,
		scrollBy: ({ top }: { top: number }) => inner.push(top),
	};
	const short = { ...list, clientHeight: 100 };
	const { parent, fire, scrolled } = inFrame("0px", [list, short], 640);
	fire("message", {
		source: parent,
		data: { channel: FLEET_PAGE_CHANNEL, type: "top-inset", px: 40 },
	});
	for (const key of ["ArrowDown", "PageDown", "End"]) {
		fire("message", {
			source: parent,
			data: { channel: FLEET_PAGE_CHANNEL, type: "scroll", key },
		});
	}
	expect(inner).toEqual([40, 350, 3_000]);
	expect(scrolled).toEqual([]);
});

test("using the page says so at most once a second", () => {
	const { sent, fire } = inFrame();
	const touches = () => sent.filter(({ type }) => type === "touched").length;
	fire("keydown", {});
	fire("pointerdown", {});
	expect(touches()).toBe(1);
});

test("Send's shortcut is answered at once, and the user's next click or key says so once", () => {
	const { parent, sent, fire } = inFrame();
	const said = () =>
		sent.map(({ type }) => type).filter((type) => /heard|acted/.test(type));
	const data = { channel: FLEET_PAGE_CHANNEL, type: "send" };
	fire("keydown", {});
	fire("message", { source: {}, data });
	expect(said()).toEqual([]);
	fire("message", { source: parent, data });
	expect(said()).toEqual(["heard"]);
	fire("wheel", { ctrlKey: false });
	expect(said()).toEqual(["heard"]);
	fire("pointerdown", {});
	fire("keydown", {});
	expect(said()).toEqual(["heard", "acted"]);
});
