import { describe, expect, test } from "bun:test";
import { cardKeyOf, moveTakesKeys, opensWithKeys } from "./cardKeys";

const press = (code: string, mods = "") =>
	cardKeyOf({
		code,
		metaKey: mods.includes("⌘"),
		shiftKey: mods.includes("⇧"),
		ctrlKey: mods.includes("⌃"),
		altKey: mods.includes("⌥"),
	} as KeyboardEvent);

describe("card keys", () => {
	test("Enter opens, ⌘Enter says yes, Tab replies", () => {
		expect(press("Enter")).toBe("open");
		expect(press("NumpadEnter")).toBe("open");
		expect(press("Enter", "⌘")).toBe("yes");
		expect(press("Tab")).toBe("reply");
	});

	test("⌘Z and Escape take an answer back", () => {
		expect(press("KeyZ", "⌘")).toBe("undo");
		expect(press("Escape")).toBe("undo");
	});

	test("other keys and modifiers stay the terminal's", () => {
		expect(press("KeyY")).toBeNull();
		expect(press("Enter", "⇧")).toBeNull();
		expect(press("Enter", "⌘⇧")).toBeNull();
		expect(press("Tab", "⇧")).toBeNull();
		expect(press("Tab", "⌃")).toBeNull();
	});

	test("a card the user moved the mouse to takes keys", () => {
		expect(opensWithKeys({ movedAt: 9_600, typedAt: 9_000 }, 10_000)).toBe(
			true,
		);
	});

	test("one that opens under a resting mouse doesn't", () => {
		expect(opensWithKeys({ movedAt: 5_000, typedAt: 0 }, 10_000)).toBe(false);
	});

	test("nor one that opens while the user types", () => {
		expect(opensWithKeys({ movedAt: 9_600, typedAt: 9_900 }, 10_000)).toBe(
			false,
		);
	});

	test("a nudge of the mouse mid-word doesn't take the keys", () => {
		expect(moveTakesKeys({ typedAt: 9_800 }, 10_000)).toBe(false);
		expect(moveTakesKeys({ typedAt: 9_000 }, 10_000)).toBe(true);
	});
});
