import { describe, expect, test } from "bun:test";
import { takesNamedHome } from "./named-home";

const packaged = {
	name: "fleet",
	production: true,
	givenHome: "/Users/me/.paradev",
};

describe("takesNamedHome", () => {
	test("the packaged app takes its own home over the one a terminal passed", () => {
		expect(takesNamedHome({ ...packaged, appProcess: true })).toBe(true);
	});

	test("the host-service it starts keeps the official home it is given", () => {
		expect(takesNamedHome({ ...packaged, appProcess: false })).toBe(false);
	});
});
