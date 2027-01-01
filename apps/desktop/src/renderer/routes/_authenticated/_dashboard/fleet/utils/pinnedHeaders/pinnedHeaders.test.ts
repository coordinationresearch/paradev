import { describe, expect, test } from "bun:test";
import {
	edgeFades,
	type ListHeader,
	pinHeaders,
	scrollTopUnderPins,
	stackHeight,
} from "./pinnedHeaders";

const ROW = 20;

/** Headers `a`, `b`, `c`… at these offsets. */
const at = (...tops: number[]): ListHeader[] =>
	tops.map((top, index) => ({
		id: String.fromCharCode(97 + index),
		kind: "project",
		top,
		height: ROW,
		pins: true,
	}));
/** `count` open projects of 200px each. */
const evenly = (count: number) =>
	at(...Array.from({ length: count }, (_, index) => index * 200));

const section = (id: string, top: number): ListHeader => ({
	id,
	kind: "section",
	top,
	height: 28,
	pins: true,
});

const ids = (headers: ListHeader[]) => headers.map(({ id }) => id).join("");

const pins = (headers: ListHeader[], scrollTop: number, height = 600) => {
	const { top, bottom } = pinHeaders(headers, { scrollTop, height }, ROW);
	return `${ids(top)}|${ids(bottom)}`;
};

describe("pinHeaders", () => {
	test("pins nothing when every header is in view", () => {
		expect(pins(at(0, 20, 300, 580), 0)).toBe("|");
	});

	test("pins headers above at the top and headers below at the bottom, in list order", () => {
		expect(pins(evenly(8), 500)).toBe("abc|gh");
	});

	test("a header sticks at its own slot, so it never moves and never shows twice", () => {
		const headers = at(0, 200, 400);
		expect(pins(headers, 1)).toBe("a|");
		expect(pins(headers, 180)).toBe("a|");
		expect(pins(headers, 181)).toBe("ab|");
		const below = at(0, 700, 900);
		expect(pins(below, 139)).toBe("a|bc");
		expect(pins(below, 140)).toBe("a|c");
	});

	test("a fraction of a pixel past its slot is still in place", () => {
		expect(pins(at(0, 200, 400), 180.4)).toBe("a|");
	});

	test("past a third of the view the farthest go first and both ends keep their nearest", () => {
		// 240px holds four rows of 20px.
		expect(pins(evenly(20), 1900, 240)).toBe("ij|lm");
		expect(pins(evenly(20), 0, 240)).toBe("|bcde");
		expect(pins(evenly(20), 3800, 240)).toBe("qrst|");
	});

	test("a short end keeps all of its headers and the other end gets the room", () => {
		expect(pins(evenly(20), 180, 240)).toBe("a|cde");
	});

	test("both groups together never pass a third, and no header is in both", () => {
		const headers = evenly(20);
		for (let scrollTop = 0; scrollTop <= 3800; scrollTop += 7) {
			const { top, bottom } = pinHeaders(
				headers,
				{ scrollTop, height: 300 },
				ROW,
			);
			expect(top.length + bottom.length).toBe(5);
			expect(new Set(ids([...top, ...bottom])).size).toBe(5);
		}
	});

	test("a view too short for one row in its third pins nothing", () => {
		expect(pins(evenly(8), 500, 59)).toBe("|");
		expect(pins(evenly(8), 500, 0)).toBe("|");
	});

	test("projects that never pin leave no gap and take no room in the limit", () => {
		const only = (...ids: string[]) =>
			evenly(20).map((header) => ({
				...header,
				pins: ids.includes(header.id),
			}));
		expect(pins(only("a", "f", "t"), 1400)).toBe("af|t");
		// 240px holds four rows of 20px.
		expect(pins(only("b", "h", "n", "t"), 0, 240)).toBe("|bhnt");
	});
});

describe("the Priority and Sessions headers", () => {
	/** Priority above `count` projects of 200px each, and Sessions below them. */
	const lanes = (count: number) => [
		section("P", 0),
		...evenly(count).map((header) => ({ ...header, top: header.top + 300 })),
		section("S", 300 + count * 200),
	];

	test("they stay however many projects are past the edge, and all of it fits a third", () => {
		const headers = lanes(20);
		for (let scrollTop = 1; scrollTop <= 3700; scrollTop += 7) {
			const { top, bottom } = pinHeaders(
				headers,
				{ scrollTop, height: 400 },
				ROW,
			);
			expect(top.at(0)?.id).toBe("P");
			expect(bottom.at(-1)?.id).toBe("S");
			expect(stackHeight([...top, ...bottom])).toBeLessThanOrEqual(400 / 3);
		}
	});

	test("a project sticks under Priority's taller header", () => {
		const headers = lanes(3);
		expect(pins(headers, 272)).toBe("P|S");
		expect(pins(headers, 273)).toBe("Pa|S");
	});

	test("Sessions sticks at the top once the list is in it", () => {
		const headers = lanes(3);
		expect(pins(headers, 900 - 28 - 3 * ROW)).toBe("Pabc|");
		expect(pins(headers, 900 - 28 - 3 * ROW + 1)).toBe("PabcS|");
	});

	test("a jump to Sessions lands it under the ones above", () => {
		expect(scrollTopUnderPins(lanes(3), 900, 600, ROW)).toBe(
			900 - 28 - 3 * ROW,
		);
	});

	test("a view with no room for them in its third pins nothing", () => {
		expect(pins(lanes(8), 500, 160)).toBe("|");
	});
});

describe("scrollTopUnderPins", () => {
	test("a header lands under the ones before it, in view", () => {
		const headers = evenly(8);
		expect(scrollTopUnderPins(headers, 800, 600, ROW)).toBe(800 - 4 * ROW);
		expect(pins(headers, 800 - 4 * ROW)).toBe("abcd|h");
	});

	test("a folder lands under its own project's header too", () => {
		expect(scrollTopUnderPins(evenly(8), 860, 600, ROW)).toBe(860 - 5 * ROW);
	});

	test("the first header lands at the list's top, with the space above it", () => {
		expect(scrollTopUnderPins(at(4, 204, 404), 4, 600, ROW)).toBe(0);
	});

	test("the first header lands at the edge when a notice is above it", () => {
		expect(scrollTopUnderPins(at(32, 232, 432), 32, 600, ROW)).toBe(32);
	});

	test("a header right after the first one is not cut off in a short list", () => {
		expect(scrollTopUnderPins(at(4, 24, 44), 24, 60, ROW)).toBe(4);
	});

	test("past the limit it lands under the group that is left, never behind it", () => {
		const headers = evenly(20);
		for (const { id, top } of headers) {
			const scrollTop = scrollTopUnderPins(headers, top, 240, ROW);
			const pinned = pinHeaders(headers, { scrollTop, height: 240 }, ROW);
			expect(ids(pinned.top)).not.toContain(id);
			expect(top - scrollTop).toBeGreaterThanOrEqual(pinned.top.length * ROW);
		}
	});
});

describe("edgeFades", () => {
	const fades = (headers: ListHeader[], scrollTop: number) =>
		edgeFades(headers, { scrollTop, height: 600 }, 2000);

	test("the usual fade stays while no header is near the edge", () => {
		expect(fades(at(300, 500), 100)).toEqual({ top: null, bottom: null });
	});

	test("the fade shrinks ahead of a header and is gone under a pinned one", () => {
		expect(fades(at(110, 670), 100)).toEqual({ top: 10, bottom: 10 });
		expect(fades(at(90, 900), 100)).toEqual({ top: 0, bottom: 0 });
	});

	test("an end of the list has no fade", () => {
		expect(fades(at(300, 500), 0).top).toBe(0);
		expect(fades(at(300, 500), 1400).bottom).toBe(0);
	});

	test("a view too short to pin keeps the usual fade", () => {
		const headers = [section("P", 0), section("S", 1800)];
		const view = { scrollTop: 500, height: 160 };
		expect(edgeFades(headers, view, 2000)).toEqual({ top: null, bottom: null });
	});
});
