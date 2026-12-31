import { expect, test } from "bun:test";
import { hasStarted, NOT_REPORTED } from "./startingAgent";

test("an agent started with a message takes the next one only when it works on the first", () => {
	expect(hasStarted(NOT_REPORTED, true)).toBe(false);
	expect(hasStarted("Attached", true)).toBe(false);
	expect(hasStarted("Start", true)).toBe(true);
	expect(hasStarted("Attached", false)).toBe(true);
});
