import { expect, test } from "bun:test";
import { splitLastWord } from "./splitLastWord";

test("only a last word with room on any line is split off", () => {
	expect(splitLastWord("🎬 Demo video")).toEqual([["🎬 Demo "], "video"]);
	expect(splitLastWord("Exports")).toEqual([[""], "Exports"]);
	expect(splitLastWord("Exports ")).toEqual(["Exports ", ""]);
	const long = `see ${"x".repeat(40)}`;
	expect(splitLastWord(long)).toEqual([long, ""]);
});
