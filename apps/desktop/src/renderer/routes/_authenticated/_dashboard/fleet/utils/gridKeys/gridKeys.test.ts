import { describe, expect, test } from "bun:test";
import { gridAction, isGridToggle, steppedSlot } from "./gridKeys";

const press = (code: string, mods: string) =>
	({
		code,
		metaKey: mods.includes("⌘"),
		shiftKey: mods.includes("⇧"),
		ctrlKey: mods.includes("⌃"),
		altKey: mods.includes("⌥"),
	}) as KeyboardEvent;
/** The user's own bindings, which aren't the defaults. */
const bindings = {
	previousView: ["meta+arrowleft", "meta+shift+arrowleft"],
	nextView: ["meta+arrowright", "meta+shift+arrowright"],
	previousTile: ["meta+arrowup"],
	nextTile: ["meta+arrowdown"],
	flip: ["meta+backslash"],
};
const action = (code: string, mods: string) =>
	gridAction(press(code, mods), bindings);

describe("grid keys", () => {
	test("⌘1 to ⌘4 pick a tile; ⌘5 is the sidebar's", () => {
		expect(action("Digit1", "⌘")).toEqual({ type: "focus", slot: 0 });
		expect(action("Digit4", "⌘")).toEqual({ type: "focus", slot: 3 });
		expect(action("Digit5", "⌘")).toBeNull();
		expect(action("Digit1", "⌘⇧")).toBeNull();
	});

	test("⌘Return opens and ⌘⇧X skips", () => {
		expect(action("Enter", "⌘")).toEqual({ type: "open" });
		expect(action("KeyX", "⌘⇧")).toEqual({ type: "skip" });
		expect(action("Enter", "⌘⇧")).toBeNull();
		expect(action("KeyX", "⌘")).toBeNull();
	});

	test("⌥Return answers and ⌘Z goes back", () => {
		expect(action("Enter", "⌥")).toEqual({ type: "answer" });
		expect(action("KeyZ", "⌘")).toEqual({ type: "back" });
		expect(action("KeyZ", "⌘⇧")).toBeNull();
	});

	test("the arrows follow the user's bindings", () => {
		expect(action("ArrowRight", "⌘")).toEqual({ type: "view", step: 1 });
		expect(action("ArrowLeft", "⌘⇧")).toEqual({ type: "view", step: -1 });
		expect(action("ArrowDown", "⌘")).toEqual({ type: "tile", step: 1 });
		expect(action("ArrowUp", "⌘")).toEqual({ type: "tile", step: -1 });
		expect(action("ArrowRight", "⌥⌘")).toBeNull();
	});

	test("⌘L flips, and so does the user's key for the right panel", () => {
		expect(action("KeyL", "⌘")).toEqual({ type: "flip" });
		expect(action("Backslash", "⌘")).toEqual({ type: "flip" });
	});

	test("leaves the terminal's own keys alone", () => {
		expect(action("Enter", "")).toBeNull();
		expect(action("Digit1", "")).toBeNull();
		expect(action("Digit1", "⌃⌘")).toBeNull();
		expect(action("ArrowLeft", "")).toBeNull();
	});

	test("⌘⇧F toggles the grid", () => {
		expect(isGridToggle(press("KeyF", "⌘⇧"))).toBe(true);
		expect(isGridToggle(press("KeyF", "⌘"))).toBe(false);
	});

	test("stepping goes 1 to 4, past empty tiles, and wraps", () => {
		const slots = ["a", null, "c", "d"];
		expect(steppedSlot(slots, 0, 1)).toBe(2);
		expect(steppedSlot(slots, 3, 1)).toBe(0);
		expect(steppedSlot(slots, 0, -1)).toBe(3);
		expect(steppedSlot(slots, null, 1)).toBe(0);
		expect(steppedSlot([null, null, null, null], null, 1)).toBeNull();
	});
});
