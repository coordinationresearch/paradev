import { describe, expect, test } from "bun:test";
import { pinnedSlots, withPin } from "./gridPins";

const pin = (workspaceId: string) => ({ workspaceId, view: "chat" });

describe("grid pins", () => {
	test("three tiles pin and the fourth stays free", () => {
		let pins = withPin([], 0, pin("a"));
		pins = withPin(pins, 2, pin("b"));
		pins = withPin(pins, 3, pin("c"));
		expect(pinnedSlots(pins)).toEqual(["a", null, "b", "c"]);
		expect(withPin(pins, 1, pin("d"))).toBe(pins);
	});

	test("a session is pinned to one tile", () => {
		const pins = withPin(withPin([], 0, pin("a")), 1, pin("a"));
		expect(pinnedSlots(pins)).toEqual([null, "a", null, null]);
	});
});
