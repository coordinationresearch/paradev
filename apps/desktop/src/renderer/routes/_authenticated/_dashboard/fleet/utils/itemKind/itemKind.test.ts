import { expect, test } from "bun:test";
import { itemKind } from "./itemKind";

test("a kind this app doesn't know has the plain mark", () => {
	expect(itemKind("page").name).toBe("Page");
	for (const kind of [undefined, "hologram", "constructor", "__proto__"])
		expect(itemKind(kind)).toEqual(itemKind(""));
});
