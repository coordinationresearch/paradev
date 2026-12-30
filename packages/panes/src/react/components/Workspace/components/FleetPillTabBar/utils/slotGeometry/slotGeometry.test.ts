import { describe, expect, test } from "bun:test";
import { insertIndexAt, scrollLeftToShow } from "./slotGeometry";

const SLOTS = [
	{ left: 0, width: 40 },
	{ left: 40, width: 120 },
	{ left: 160, width: 60 },
];

describe("insertIndexAt", () => {
	test("goes by each tab's own middle", () => {
		expect(insertIndexAt(10, SLOTS)).toBe(0);
		expect(insertIndexAt(30, SLOTS)).toBe(1);
		expect(insertIndexAt(99, SLOTS)).toBe(1);
		expect(insertIndexAt(101, SLOTS)).toBe(2);
		expect(insertIndexAt(500, SLOTS)).toBe(3);
		expect(insertIndexAt(5, [])).toBe(0);
	});
});

describe("scrollLeftToShow", () => {
	const view = { width: 100, fade: 10 };

	test("stays put for a tab in view", () => {
		expect(
			scrollLeftToShow({ left: 20, width: 40 }, { ...view, scrollLeft: 0 }),
		).toBeNull();
		expect(
			scrollLeftToShow({ left: 0, width: 40 }, { ...view, scrollLeft: 0 }),
		).toBeNull();
	});

	test("scrolls just far enough, past the fade", () => {
		expect(
			scrollLeftToShow({ left: 160, width: 60 }, { ...view, scrollLeft: 0 }),
		).toBe(130);
		expect(
			scrollLeftToShow({ left: 40, width: 60 }, { ...view, scrollLeft: 130 }),
		).toBe(30);
		expect(
			scrollLeftToShow({ left: 0, width: 40 }, { ...view, scrollLeft: 130 }),
		).toBe(0);
	});

	test("shows the start of a tab wider than the view", () => {
		expect(
			scrollLeftToShow({ left: 200, width: 300 }, { ...view, scrollLeft: 0 }),
		).toBe(190);
	});
});
