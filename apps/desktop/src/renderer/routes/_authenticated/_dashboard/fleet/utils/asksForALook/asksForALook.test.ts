import { expect, test } from "bun:test";
import { asksForALook } from "./asksForALook";

test("a reply asks for a look in every stage that waits on the user, and in none that runs without the user", () => {
	const stages = [
		"grill",
		"quick",
		"review",
		"peek",
		"done",
		"running",
		"scheduled",
		"later",
	] as const;
	expect(stages.filter(asksForALook)).toEqual([
		"grill",
		"quick",
		"review",
		"peek",
		"done",
	]);
	expect(asksForALook(null)).toBe(false);
});
