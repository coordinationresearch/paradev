import { afterEach, beforeEach, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { useCommandHeldStore, watchCommand } from "./commandHeld";

if (!GlobalRegistrator.isRegistered) GlobalRegistrator.register();

const isHeld = () => useCommandHeldStore.getState().isHeld;
const wait = () => new Promise((resolve) => setTimeout(resolve, 5));
const key = (type: "keydown" | "keyup", name: string, metaKey: boolean) =>
	window.dispatchEvent(new KeyboardEvent(type, { key: name, metaKey }));

let stop: () => void;
beforeEach(() => {
	stop = watchCommand(1);
});
afterEach(() => stop());

test("⌘ counts as held after a moment, until it's released", async () => {
	key("keydown", "Meta", true);
	expect(isHeld()).toBe(false);
	await wait();
	expect(isHeld()).toBe(true);
	key("keydown", "2", true);
	expect(isHeld()).toBe(true);
	key("keyup", "Meta", false);
	expect(isHeld()).toBe(false);
});

test("another shortcut shows nothing, and a quick ⌘2 still does", async () => {
	key("keydown", "Meta", true);
	key("keydown", "c", true);
	await wait();
	expect(isHeld()).toBe(false);
	key("keydown", "Meta", true);
	key("keydown", "2", true);
	await wait();
	expect(isHeld()).toBe(true);
});

test("a key-up lost to another app doesn't leave it held", async () => {
	for (const lost of [
		() => window.dispatchEvent(new Event("blur")),
		() => key("keydown", "a", false),
		() => window.dispatchEvent(new PointerEvent("pointermove")),
	]) {
		key("keydown", "Meta", true);
		await wait();
		expect(isHeld()).toBe(true);
		lost();
		expect(isHeld()).toBe(false);
	}
});
