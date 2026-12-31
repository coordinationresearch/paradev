import { expect, test } from "bun:test";
import { HEADER_PILL_CLASS, HEADER_PILL_SLOT_CLASS } from "./header-pill";

test("a header pill over a page never blurs what is behind it", () => {
	for (const className of [HEADER_PILL_CLASS, HEADER_PILL_SLOT_CLASS]) {
		expect(className).not.toContain("backdrop-");
		expect(className).not.toMatch(/bg-popover\/\d/);
	}
});
