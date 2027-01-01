import { expect, test } from "bun:test";
import { runInNewContext } from "node:vm";
import { FLEET_PAGE_CHANNEL as channel } from "shared/types/fleet-pages";
import { GLASS_SCRIPT } from "./glass-script";

const DARK = [20, 20, 20, 255];
const WHITE = [255, 255, 255, 255];
const NONE = [0, 0, 0, 0];

/** A page whose computed colors are pixels, as only a browser reads CSS ones. */
function pageWith({
	colorScheme = "dark",
	root = NONE,
	body = DARK,
	picture = "none",
}) {
	let hear = (_event: unknown) => {};
	const sent: unknown[] = [];
	const parent = { postMessage: (message: unknown) => sent.push(message) };
	const own = { name: "the page's own" };
	const document = {
		documentElement: {
			colorScheme,
			backgroundColor: root,
			backgroundImage: "none",
		},
		body: { backgroundColor: body, backgroundImage: picture },
		adoptedStyleSheets: [own] as unknown[],
		createElement: () => ({
			getContext: () => ({
				fillRect: () => {},
				getImageData() {
					return { data: (this as { fillStyle?: number[] }).fillStyle };
				},
			}),
		}),
	};
	runInNewContext(GLASS_SCRIPT, {
		parent,
		document,
		getComputedStyle: (element: object) => element,
		CSSStyleSheet: class {
			replaceSync() {}
		},
		addEventListener: (_type: string, listener: typeof hear) => {
			hear = listener;
		},
	});
	const ask = (theme: string | null, source: unknown = parent) =>
		hear({ source, data: { channel, type: "glass", theme } });
	return { ask, sent, sheets: () => document.adoptedStyleSheets, own };
}

test("a page of the pane's theme clears its ground, and gets it back", () => {
	const { ask, sent, sheets, own } = pageWith({});
	ask("dark", {});
	expect(sent).toEqual([]);
	ask("dark");
	ask("dark");
	expect(sheets()).toHaveLength(2);
	ask(null);
	expect(sheets()).toEqual([own]);
	expect(sent).toEqual([
		{ channel, type: "glass", isClear: true },
		{ channel, type: "glass", isClear: true },
		{ channel, type: "glass", isClear: false },
	]);
});

test("a page whose words glass would hide keeps its ground", () => {
	for (const page of [
		pageWith({ colorScheme: "light", body: WHITE }),
		pageWith({ body: WHITE }),
		pageWith({ root: WHITE, body: DARK }),
		pageWith({ picture: "linear-gradient(red, blue)" }),
	]) {
		page.ask("dark");
		expect(page.sent).toEqual([{ channel, type: "glass", isClear: false }]);
		expect(page.sheets()).toEqual([page.own]);
	}
});
