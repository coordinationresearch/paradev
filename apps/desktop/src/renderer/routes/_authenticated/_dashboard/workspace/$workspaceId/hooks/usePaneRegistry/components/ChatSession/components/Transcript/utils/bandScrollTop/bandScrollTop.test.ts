import { describe, expect, test } from "bun:test";
import { bandScrollTop, pageWithin } from "./bandScrollTop";

const at = (
	top: number,
	bottom: number,
	direction: 1 | -1,
	scrollTop = 1000,
) => ({ top, bottom, direction, scrollTop, view: 600, max: 5000 });

describe("bandScrollTop", () => {
	test("a message in the middle third stays where it is", () => {
		expect(bandScrollTop(at(1210, 1390, -1))).toBeNull();
		expect(bandScrollTop(at(1210, 1390, 1))).toBeNull();
	});

	test("going up, a message above the middle third comes down to its top", () => {
		expect(bandScrollTop(at(900, 960, -1))).toBe(700);
	});

	test("going down, a message below the middle third comes up to its bottom", () => {
		expect(bandScrollTop(at(1500, 1560, 1))).toBe(1160);
	});

	test("going down, a long message never loses its first line", () => {
		expect(bandScrollTop(at(1500, 2050, 1))).toBe(1500);
	});

	test("going up, a long message that fits shows whole", () => {
		expect(bandScrollTop(at(900, 1450, -1))).toBe(850);
	});

	test("a message taller than the view shows the edge the user came in by", () => {
		expect(bandScrollTop(at(100, 1100, -1))).toBe(500);
		expect(bandScrollTop(at(1500, 2500, 1))).toBe(1500);
	});

	test("the ends of the chat stop it", () => {
		expect(bandScrollTop(at(0, 40, -1, 50))).toBe(0);
		expect(bandScrollTop(at(5500, 5560, 1, 4990))).toBe(5000);
	});
});

describe("pageWithin", () => {
	test("moves half a view at a time until the far edge shows", () => {
		expect(pageWithin(at(0, 1600, -1))).toBe(700);
		expect(pageWithin(at(900, 1700, -1))).toBe(900);
		expect(pageWithin(at(1000, 1700, -1))).toBeNull();
		expect(pageWithin(at(900, 2500, 1))).toBe(1300);
		expect(pageWithin(at(900, 1700, 1))).toBe(1100);
		expect(pageWithin(at(900, 1600, 1))).toBeNull();
	});

	test("a message that fits is one step", () => {
		expect(pageWithin(at(800, 1200, -1))).toBeNull();
	});
});
