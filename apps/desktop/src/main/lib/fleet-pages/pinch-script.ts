import { PAGE_PINCH_ZOOM_RUNTIME_SOURCE } from "@superset/shared/page-zoom";
import { FLEET_PAGE_CHANNEL } from "shared/types/fleet-pages";

const TOUCH_EVERY_MS = 1_000;

/**
 * The app's own code, run in a page's frame each time it loads; the page's own
 * scripts stay blocked. A pinch there becomes a message to the pane, which
 * scales the frame, and the pane names how much of the page's top its pills
 * cover. The messages hold only numbers, so any window may read them.
 */
export const PINCH_SCRIPT = `(() => {
	const channel = ${JSON.stringify(FLEET_PAGE_CHANNEL)};
	const send = (message) => parent.postMessage({ channel, ...message }, "*");
	const pinch = (${PAGE_PINCH_ZOOM_RUNTIME_SOURCE})((viewport) =>
		send({ type: "pinch", viewport }),
	);
	const moved = new Map();
	const scrollsInside = (element) => {
		for (let up = element.parentElement; up; up = up.parentElement) {
			if (up === document.body || up === document.documentElement) return false;
			if (/auto|scroll|hidden/.test(getComputedStyle(up).overflowY)) return true;
		}
		return false;
	};
	const stuckTop = (element) => {
		const { position, top } = getComputedStyle(element);
		const px = parseFloat(top);
		if (!Number.isFinite(px)) return null;
		if (position === "sticky") return scrollsInside(element) ? null : px;
		const isBar = position === "fixed" && element.offsetHeight < innerHeight * 0.9;
		return isBar && px >= 0 && px < 48 ? px : null;
	};
	const layerTop = (element) => {
		const { position, top, paddingTop } = getComputedStyle(element);
		const isLayer =
			position === "fixed" &&
			element.childElementCount > 0 &&
			element.offsetHeight >= innerHeight * 0.9 &&
			Math.abs(parseFloat(top)) < 48;
		return isLayer ? parseFloat(paddingTop) || 0 : null;
	};
	let ownTop;
	let topInset = 0;
	const setTopInset = (px) => {
		topInset = px;
		const root = document.documentElement.style;
		if (!ownTop) {
			const { paddingTop, scrollPaddingTop } = getComputedStyle(document.documentElement);
			ownTop = [paddingTop, scrollPaddingTop].map((own) => parseFloat(own) || 0);
		}
		root.setProperty("padding-top", ownTop[0] + px + "px", "important");
		root.setProperty("scroll-padding-top", ownTop[1] + px + "px");
		if (!moved.size) {
			for (const element of document.body?.querySelectorAll("*") ?? []) {
				const top = stuckTop(element);
				const layer = top === null ? layerTop(element) : null;
				if (top !== null) moved.set(element, ["top", top]);
				if (layer !== null) {
					moved.set(element, ["padding-top", layer]);
					element.style.setProperty("box-sizing", "border-box", "important");
				}
			}
		}
		for (const [element, [property, own]] of moved) {
			element.style.setProperty(property, own + px + "px", "important");
		}
		send({ type: "top-inset", px });
	};
	const innerScroller = () => {
		const root = document.documentElement;
		const isFixed = [root, document.body].some((element) =>
			/hidden|clip/.test(getComputedStyle(element).overflowY),
		);
		if (!isFixed && root.scrollHeight - innerHeight > topInset) return null;
		let largest = null;
		let most = 0;
		for (const element of [document.body, ...document.body.querySelectorAll("*")]) {
			const { clientWidth, clientHeight, scrollHeight } = element;
			const area = clientWidth * clientHeight;
			if (!(area > most) || scrollHeight <= clientHeight) continue;
			if (!/auto|scroll/.test(getComputedStyle(element).overflowY)) continue;
			if (!element.checkVisibility({ visibilityProperty: true })) continue;
			largest = element;
			most = area;
		}
		return largest;
	};
	const scrollKey = (key) => {
		const inner = innerScroller();
		const line = 40;
		const screen = (inner?.clientHeight ?? innerHeight) * 0.875;
		const all = (inner ?? document.documentElement).scrollHeight;
		const by = {
			ArrowUp: -line,
			ArrowDown: line,
			PageUp: -screen,
			PageDown: screen,
			" ": screen,
			Home: -all,
			End: all,
		}[key];
		if (by) (inner ?? window).scrollBy({ top: by });
	};
	let isPressed = false;
	addEventListener("message", ({ source, data }) => {
		if (source !== parent || data?.channel !== channel) return;
		if (data.type === "reset-pinch") pinch.reset();
		if (data.type === "top-inset" && data.px >= 0) setTopInset(data.px);
		if (data.type === "scroll") scrollKey(data.key);
		// The page's own scripts came first, so they have saved by now.
		if (data.type === "send") {
			isPressed = true;
			send({ type: "heard" });
		}
	});
	let touchedAt = -Infinity;
	const touch = () => {
		const now = Date.now();
		if (now - touchedAt < ${TOUCH_EVERY_MS}) return;
		touchedAt = now;
		send({ type: "touched" });
	};
	for (const type of ["wheel", "keydown", "pointerdown"]) {
		addEventListener(type, touch, { capture: true, passive: true });
	}
	const act = () => {
		if (isPressed) send({ type: "acted" });
		isPressed = false;
	};
	for (const type of ["keydown", "pointerdown"]) {
		addEventListener(type, act, { capture: true, passive: true });
	}
	addEventListener("pointermove", ({ buttons }) => buttons && touch(), {
		capture: true,
		passive: true,
	});
	pinch.enable();
	send({ type: "ready" });
})();`;
