import { FLEET_PAGE_CHANNEL } from "shared/types/fleet-pages";

/**
 * Run in a page's frame before PINCH_SCRIPT. The pane asks for a clear ground
 * and names its theme. A page of the other theme keeps its own ground, as its
 * words would be unreadable on that glass, and Chromium paints a frame of
 * another `color-scheme` solid. So does a page with a picture behind it.
 */
export const GLASS_SCRIPT = `(() => {
	const channel = ${JSON.stringify(FLEET_PAGE_CHANNEL)};
	const clear = new CSSStyleSheet();
	clear.replaceSync(\`
		:root, body { background-color: transparent !important; }
		:root {
			--sp-muted: color-mix(in srgb, var(--sp-text) 88%, var(--sp-bg));
			--sp-surface: light-dark(
				color-mix(in srgb, var(--sp-text) 3%, var(--sp-bg)),
				color-mix(in srgb, var(--sp-text) 12%, var(--sp-bg))
			);
			--sp-border: color-mix(in srgb, var(--sp-text) 16%, transparent);
		}
	\`);
	const lightOf = (color) => {
		const context = document.createElement("canvas").getContext("2d");
		context.fillStyle = color;
		context.fillRect(0, 0, 1, 1);
		const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
		return alpha ? (red + green + blue) / 765 : null;
	};
	const canClear = (theme) => {
		const root = getComputedStyle(document.documentElement);
		const body = getComputedStyle(document.body);
		if (root.colorScheme !== theme) return false;
		if (root.backgroundImage !== "none" || body.backgroundImage !== "none") return false;
		const light = lightOf(root.backgroundColor) ?? lightOf(body.backgroundColor);
		return light === null || light > 0.5 === (theme === "light");
	};
	addEventListener("message", ({ source, data }) => {
		if (source !== parent || data?.channel !== channel || data.type !== "glass") return;
		const others = document.adoptedStyleSheets.filter((sheet) => sheet !== clear);
		document.adoptedStyleSheets = others;
		const isClear = data.theme !== null && canClear(data.theme);
		if (isClear) document.adoptedStyleSheets = [...others, clear];
		parent.postMessage({ channel, type: "glass", isClear }, "*");
	});
})();`;
