import { describe, expect, test } from "bun:test";
import { macMarks } from "./macMarks";

describe("macMarks", () => {
	test("each Mac gets its first letter, and this Mac none", () => {
		const marks = macMarks(
			["Studio32", "Mac64", "Pro16", "Mac128"],
			["Mac128"],
		);
		expect(Object.fromEntries(marks)).toEqual({
			Studio32: "S",
			Mac64: "M",
			Pro16: "P",
		});
	});

	test("two Macs sharing a letter add their first digit, or a second letter", () => {
		expect(Object.fromEntries(macMarks(["Mac64", "Mac128", "Pro16"]))).toEqual({
			Mac64: "M6",
			Mac128: "M1",
			Pro16: "P",
		});
		expect(Object.fromEntries(macMarks(["mini", "Mac"]))).toEqual({
			mini: "mi",
			Mac: "Ma",
		});
	});

	test("a name listed twice is one Mac", () => {
		expect(
			Object.fromEntries(macMarks(["Mac64", "Mac64", "Studio32"])),
		).toEqual({
			Mac64: "M",
			Studio32: "S",
		});
	});
});
