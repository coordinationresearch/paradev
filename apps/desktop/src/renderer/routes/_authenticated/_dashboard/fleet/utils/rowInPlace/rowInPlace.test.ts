import { describe, expect, test } from "bun:test";
import { planPlace } from "./rowInPlace";

const NO_LIMIT = Number.POSITIVE_INFINITY;
const plan = (input: Partial<Parameters<typeof planPlace>[0]>) =>
	planPlace({
		rowTop: 0,
		offset: 0,
		contentHeight: 1000,
		viewHeight: 400,
		maxRoom: NO_LIMIT,
		...input,
	});

describe("planPlace", () => {
	test("scrolls when the list is long enough", () => {
		expect(plan({ rowTop: 500, offset: 100 })).toEqual({
			scrollTop: 400,
			above: 0,
			below: 0,
		});
	});

	test("adds room above a row held lower than the list reaches", () => {
		expect(plan({ rowTop: 60, offset: 300 })).toEqual({
			scrollTop: 0,
			above: 240,
			below: 0,
		});
	});

	test("adds room below a row held higher than the list reaches", () => {
		expect(plan({ rowTop: 950, offset: 100 })).toEqual({
			scrollTop: 850,
			above: 0,
			below: 250,
		});
	});

	test("a list shorter than the view still holds its row", () => {
		expect(plan({ rowTop: 60, offset: 20, contentHeight: 200 })).toEqual({
			scrollTop: 40,
			above: 0,
			below: 240,
		});
	});

	test("with no room allowed the row stops where the list ends", () => {
		expect(plan({ rowTop: 60, offset: 300, maxRoom: 0 })).toEqual({
			scrollTop: 0,
			above: 0,
			below: 0,
		});
		expect(plan({ rowTop: 950, offset: 100, maxRoom: 0 }).scrollTop).toBe(600);
	});
});
