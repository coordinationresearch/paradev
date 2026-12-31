import { expect, test } from "bun:test";
import { asPlainText } from "./asPlainText";

test("a long value is shortened, and says so", () => {
	expect(asPlainText("a".repeat(200))).toBe("a".repeat(200));
	expect(asPlainText("a".repeat(201))).toBe(`${"a".repeat(200)}…`);
});

test("characters that would hide or turn text are spelled out", () => {
	expect(asPlainText("keep\u202eeteled\u200b\n")).toBe(
		"keep\\u202eeteled\\u200b\\u000a",
	);
	expect(asPlainText("Größe 👩‍💻 はい")).toBe("Größe 👩‍💻 はい");
});
