import { describe, expect, test } from "bun:test";
import { pickRowStep } from "./rowStep";

const ids = ["a", "b", "c", "d", "e"];
const step = (from: string, direction: 1 | -1, shown: string) =>
	pickRowStep(ids, from, direction, (id) => shown.includes(id));

describe("pickRowStep", () => {
	test("opens the next or previous row, wrapping at the ends", () => {
		expect(step("b", 1, "abcde")).toBe("c");
		expect(step("b", -1, "abcde")).toBe("a");
		expect(step("e", 1, "abcde")).toBe("a");
		expect(step("a", -1, "abcde")).toBe("e");
	});

	test("passes over rows that aren't on screen", () => {
		expect(step("a", 1, "ade")).toBe("d");
		expect(step("d", -1, "ade")).toBe("a");
		expect(step("a", -1, "abc")).toBe("c");
	});

	test("starts at its own place from a row that isn't on screen", () => {
		expect(step("c", 1, "abde")).toBe("d");
		expect(step("c", -1, "abde")).toBe("b");
	});

	test("starts at the near end from a workspace not listed", () => {
		expect(step("x", 1, "bcd")).toBe("b");
		expect(step("x", -1, "bcd")).toBe("d");
	});

	test("stays put when no other row is on screen", () => {
		expect(step("a", 1, "a")).toBeNull();
		expect(pickRowStep([], "a", -1, () => true)).toBeNull();
	});
});
