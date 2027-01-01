import { describe, expect, test } from "bun:test";
import { EMPTY_SLOTS } from "../assignSlots";
import { insertOrder, leaveOrder, reorder, swapOrder } from "./gridOrder";

const FULL = ["a", "b", "c", "d"];

describe("the grid's order", () => {
	test("the next one takes the big spot and the cards move up", () => {
		expect(reorder(FULL, leaveOrder(0, EMPTY_SLOTS))).toEqual([
			"b",
			"c",
			"d",
			null,
		]);
	});

	test("the first card that waits on the user comes before one that works", () => {
		const order = leaveOrder(0, EMPTY_SLOTS, [true, false, true, false]);
		expect(reorder(FULL, order)).toEqual(["c", "b", "d", null]);
	});

	test("a card goes and the ones above it stay", () => {
		expect(reorder(FULL, leaveOrder(2, EMPTY_SLOTS))).toEqual([
			"a",
			"b",
			"d",
			null,
		]);
	});

	test("a pinned card stays put while others pass it", () => {
		const pinned = [null, "b", null, null];
		expect(reorder(FULL, leaveOrder(0, pinned))).toEqual(["c", "b", "d", null]);
		expect(reorder(FULL, leaveOrder(1, pinned))).toEqual(FULL);
	});

	test("a pinned session in the big spot goes behind the cards", () => {
		const pinned = ["a", null, "c", null];
		expect(reorder(FULL, leaveOrder(0, pinned))).toEqual(["b", "d", "c", "a"]);
	});

	test("room at the top pushes the last unpinned card off", () => {
		expect(reorder(FULL, insertOrder(0, EMPTY_SLOTS))).toEqual([
			null,
			"a",
			"b",
			"c",
		]);
		expect(reorder(FULL, insertOrder(0, ["a", null, null, "d"]))).toEqual([
			null,
			"a",
			"b",
			"d",
		]);
		expect(reorder(FULL, insertOrder(2, EMPTY_SLOTS))).toEqual([
			"a",
			"b",
			null,
			"c",
		]);
	});

	test("two sessions trade places", () => {
		expect(reorder(FULL, swapOrder(0, 2))).toEqual(["c", "b", "a", "d"]);
	});
});
