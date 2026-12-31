import { expect, test } from "bun:test";
import { messageWords } from "./messageWords";

test("keeps the quote and the pasted text around the user's words", () => {
	expect(
		messageWords({
			quotes: ["one\n\ntwo"],
			text: "Fix this.",
			pastedTexts: ["log line"],
		}),
	).toBe("> one\n>\n> two\n\nFix this.\n\nlog line");
	expect(messageWords({ quotes: [], text: "", pastedTexts: ["log"] })).toBe(
		"log",
	);
});
