import { describe, expect, test } from "bun:test";
import { parseLinks } from "./read-links";

describe("parseLinks", () => {
	test("gives each link with its time in ms", () => {
		const link = { from: "a", to: "b", kind: "mention", text: "see it" };
		const output = JSON.stringify({ v: 1, rows: [{ ...link, at: 1.5 }] });
		expect(parseLinks(output)).toEqual([
			{ from: "a", to: "b", kind: "mention", text: "see it", at: 1500 },
		]);
	});

	test("an older hook's silence is a failure", () => {
		expect(() => parseLinks("")).toThrow();
	});
});
