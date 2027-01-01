import { describe, expect, test } from "bun:test";
import { durationFor } from "./toastTiming";

const action = { label: "Retry", onClick: () => {} };

describe("durationFor", () => {
	test("gives an error ten seconds", () => {
		expect(durationFor({ type: "error" })).toBe(10_000);
	});

	test("keeps an error with a button until it is closed", () => {
		expect(durationFor({ type: "error", action })).toBe(
			Number.POSITIVE_INFINITY,
		);
	});

	test("leaves every other toast to its own time", () => {
		expect(durationFor({ type: "success", action })).toBeUndefined();
		expect(durationFor({})).toBeUndefined();
	});
});
