import { expect, test } from "bun:test";
import { tabsThatFit } from "./tabsThatFit";

const FOUR = [100, 100, 100, 100];

test("everything shows when it fits, with no room kept for a menu", () => {
	expect(tabsThatFit(FOUR, 0, 400, 80)).toEqual([0, 1, 2, 3]);
});

test("the first tabs show beside the menu", () => {
	expect(tabsThatFit(FOUR, 0, 399, 80)).toEqual([0, 1, 2]);
	expect(tabsThatFit(FOUR, 1, 290, 80)).toEqual([0, 1]);
});

test("an open tab further on takes the last place", () => {
	expect(tabsThatFit(FOUR, 3, 390, 80)).toEqual([0, 1, 3]);
	expect(tabsThatFit([60, 100, 200], 2, 350, 80)).toEqual([0, 2]);
});

test("the open tab shows however narrow the row is", () => {
	expect(tabsThatFit(FOUR, 2, 90, 80)).toEqual([2]);
	expect(tabsThatFit(FOUR, 0, 90, 80)).toEqual([0]);
});

test("with no open tab the first one shows", () => {
	expect(tabsThatFit(FOUR, -1, 90, 80)).toEqual([0]);
	expect(tabsThatFit([], -1, 90, 80)).toEqual([]);
});
