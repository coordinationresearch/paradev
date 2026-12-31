import { expect, test } from "bun:test";
import {
	forgetTouches,
	isReading,
	msUntilIdle,
	noteTouched,
	READING_MS,
} from "./pageTouches";

test("the user counts as reading for 30 seconds after the user's last touch", () => {
	expect(isReading("a", 0)).toBe(false);
	noteTouched("a", 1_000);
	expect(isReading("a", 1_000 + READING_MS - 1)).toBe(true);
	expect(msUntilIdle("a", 11_000)).toBe(READING_MS - 10_000);
	expect(isReading("a", 1_000 + READING_MS)).toBe(false);
	expect(isReading("b", 1_000)).toBe(false);
	forgetTouches("a");
	expect(isReading("a", 1_000)).toBe(false);
});
