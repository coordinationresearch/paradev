import { describe, expect, test } from "bun:test";
import { warmTerminal } from "./warmTerminal";

describe("warmTerminal", () => {
	test("attached here and still in the registry: warm", () => {
		expect(warmTerminal("t", new Set(["t"]), () => true)).toBe(true);
	});

	test("attached here once, but the registry evicted the runtime: held again", () => {
		expect(warmTerminal("t", new Set(["t"]), () => false)).toBe(false);
	});

	test("in the registry only through a title subscription: held", () => {
		expect(warmTerminal("t", new Set(), () => true)).toBe(false);
	});
});
