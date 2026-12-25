import { describe, expect, test } from "bun:test";
import { gridAction, isGridToggle } from "./gridKeys";

const press = (code: string, mods: string) => ({
	code,
	metaKey: mods.includes("⌘"),
	shiftKey: mods.includes("⇧"),
	ctrlKey: mods.includes("⌃"),
	altKey: mods.includes("⌥"),
});

describe("grid keys", () => {
	test("⌘1 to ⌘4 pick a tile; ⌘5 is the sidebar's", () => {
		expect(gridAction(press("Digit1", "⌘"))).toEqual({
			type: "focus",
			slot: 0,
		});
		expect(gridAction(press("Digit4", "⌘"))).toEqual({
			type: "focus",
			slot: 3,
		});
		expect(gridAction(press("Digit5", "⌘"))).toBeNull();
		expect(gridAction(press("Digit1", "⌘⇧"))).toBeNull();
	});

	test("⌘Return opens and ⌘⇧X skips", () => {
		expect(gridAction(press("Enter", "⌘"))).toEqual({ type: "open" });
		expect(gridAction(press("KeyX", "⌘⇧"))).toEqual({ type: "skip" });
		expect(gridAction(press("Enter", "⌘⇧"))).toBeNull();
		expect(gridAction(press("KeyX", "⌘"))).toBeNull();
	});

	test("leaves the terminal's own keys alone", () => {
		expect(gridAction(press("Enter", ""))).toBeNull();
		expect(gridAction(press("Digit1", ""))).toBeNull();
		expect(gridAction(press("Digit1", "⌃⌘"))).toBeNull();
	});

	test("⌘⇧F toggles the grid", () => {
		expect(isGridToggle(press("KeyF", "⌘⇧"))).toBe(true);
		expect(isGridToggle(press("KeyF", "⌘"))).toBe(false);
	});
});
