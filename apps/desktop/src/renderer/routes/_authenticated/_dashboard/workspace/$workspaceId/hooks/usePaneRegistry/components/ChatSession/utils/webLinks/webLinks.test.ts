import { describe, expect, test } from "bun:test";
import { env } from "renderer/env.renderer";
import { firstWebLink, loneWebLink } from "./webLinks";

const POST = "https://x.com/ada/status/123";

describe("loneWebLink", () => {
	test.each([
		[POST, POST],
		[`  ${POST}.`, POST],
		[`- ${POST}`, POST],
		[`2. ${POST}`, POST],
		[`<${POST}>`, POST],
		[`[the post](${POST})`, POST],
		[
			"https://en.wikipedia.org/wiki/Engine_(disambiguation)",
			"https://en.wikipedia.org/wiki/Engine_(disambiguation)",
		],
		["https://example.com/guide_", "https://example.com/guide_"],
		[`The post: ${POST}`, null],
		[`${POST} is up`, null],
		[`> ${POST}`, null],
		[`\`${POST}\``, null],
		["http://localhost:3000/", null],
		["https://user:pass@example.com/", null],
		["https://github.com/example-org/relay/pull/482", null],
		[`${env.NEXT_PUBLIC_WEB_URL}/page/report-a3f9k`, null],
		["", null],
	])("%s", (line, expected) => {
		expect(loneWebLink(line)).toBe(expected);
	});
});

test("a message's first web address, wherever it is", () => {
	expect(firstWebLink(`can we do this? (${POST}), please`)).toEqual({
		url: POST,
		isWhole: false,
	});
	expect(firstWebLink(` ${POST}\n`)).toEqual({ url: POST, isWhole: true });
	expect(firstWebLink("https://example.com/guide_")).toEqual({
		url: "https://example.com/guide_",
		isWhole: true,
	});
	expect(firstWebLink(`see **${POST}**.`)?.url).toBe(POST);
	expect(firstWebLink(`see _${POST}_`)?.url).toBe(POST);
	expect(firstWebLink("no link here")).toBeNull();
});
