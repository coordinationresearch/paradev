import { describe, expect, test } from "bun:test";
import { isSettled, keepKnown, type TurnWhere } from "./turnWhere";

const where = (
	landed: "yes" | "no" | "unknown",
	mac?: "yes" | "no" | "unknown",
	phone?: "yes" | "no" | "unknown",
): TurnWhere => ({
	landed: { state: landed },
	...(mac && { mac: { state: mac } }),
	...(phone && { phone: { state: phone } }),
});

describe("isSettled", () => {
	test("is read until nothing can change", () => {
		for (const done of [
			{},
			where("yes"),
			where("yes", "yes"),
			where("yes", undefined, "yes"),
		])
			expect(isSettled(done)).toBe(true);
		for (const open of [
			where("no"),
			where("unknown"),
			where("yes", "no"),
			where("yes", "unknown"),
			where("yes", "yes", "no"),
			where("yes", undefined, "unknown"),
		])
			expect(isSettled(open)).toBe(false);
	});
});

describe("keepKnown", () => {
	test("a read that fails takes nothing back", () => {
		const known = where("yes", "yes");
		expect(keepKnown(known, where("unknown"))).toEqual(known);
		expect(keepKnown(known, where("yes", "unknown"))).toEqual(known);
		const there = where("yes", "yes", "yes");
		expect(keepKnown(there, where("yes", "unknown", "unknown"))).toEqual(there);
		expect(keepKnown(there, where("unknown"))).toEqual(there);
		expect(keepKnown(undefined, where("unknown"))).toEqual(where("unknown"));
	});

	test("a build that waited can have installed since", () => {
		const waits = where("yes", "yes", "no");
		const unsure = where("yes", "yes", "unknown");
		expect(keepKnown(waits, where("yes", "yes", "unknown"))).toEqual(unsure);
		expect(keepKnown(waits, where("unknown"))).toEqual(unsure);
	});

	test("what git says now replaces what it said", () => {
		expect(keepKnown(where("yes", "yes"), where("no"))).toEqual(where("no"));
		expect(keepKnown(where("no"), where("yes", "no"))).toEqual(
			where("yes", "no"),
		);
	});
});
