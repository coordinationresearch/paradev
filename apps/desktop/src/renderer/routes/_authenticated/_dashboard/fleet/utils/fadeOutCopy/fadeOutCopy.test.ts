import { afterAll, afterEach, beforeEach, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

const alreadyRegistered = GlobalRegistrator.isRegistered;
if (!alreadyRegistered) GlobalRegistrator.register();
const { fadeOutCopy } = await import("./fadeOutCopy");

const realAnimate = Element.prototype.animate;
const realMatchMedia = globalThis.matchMedia;
let finish = () => {};
let isStill = false;

beforeEach(() => {
	isStill = false;
	globalThis.matchMedia = (() => ({
		matches: isStill,
	})) as unknown as typeof matchMedia;
	Element.prototype.animate = (() => ({
		finished: new Promise<void>((resolve) => {
			finish = resolve;
		}),
	})) as unknown as typeof realAnimate;
	document.body.innerHTML =
		'<div role="dialog" data-fleet-new-workspace class="card">words</div>';
});
afterEach(() => {
	document.body.innerHTML = "";
});
afterAll(() => {
	Element.prototype.animate = realAnimate;
	globalThis.matchMedia = realMatchMedia;
	if (!alreadyRegistered) GlobalRegistrator.unregister();
});

const card = () => document.querySelector<HTMLElement>(".card") as HTMLElement;

test("the copy stays after the card is gone, then goes when it has faded", async () => {
	const real = card();
	fadeOutCopy([real]);
	real.remove();
	expect(card().textContent).toBe("words");
	finish();
	await Promise.resolve();
	await Promise.resolve();
	expect(document.querySelector(".card")).toBeNull();
});

test("nothing takes the copy for an open dialog, and it takes no keys", () => {
	const real = card();
	fadeOutCopy([real]);
	real.remove();
	expect(
		document.querySelector("[role=dialog], [data-fleet-new-workspace]"),
	).toBeNull();
	expect(card().inert).toBe(true);
	expect(card().style.pointerEvents).toBe("none");
});

test("with Reduce Motion on, it closes at once", () => {
	isStill = true;
	fadeOutCopy([card()]);
	expect(document.querySelectorAll(".card")).toHaveLength(1);
});
