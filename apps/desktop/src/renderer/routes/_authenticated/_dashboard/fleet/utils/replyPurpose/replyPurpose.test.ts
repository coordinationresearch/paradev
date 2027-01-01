import { describe, expect, test } from "bun:test";
import { replyPurpose } from "./replyPurpose";

describe("replyPurpose", () => {
	test("takes the first sentence and leaves the rest of the reply", () => {
		expect(
			replyPurpose(
				'What this session is for: you asked for dark invoices. I read "in voice" as invoice.\n\n- **Chart:** lighter.',
			),
		).toEqual({
			purpose: "You asked for dark invoices.",
			rest: 'I read "in voice" as invoice.\n\n- **Chart:** lighter.',
		});
	});

	test("reads the label in bold, and keeps Markdown", () => {
		for (const label of [
			"**What this session is for:**",
			"**What this session is for**:",
		])
			expect(replyPurpose(`${label} fixing \`a.ts\`.\n\nIt works.`)).toEqual({
				purpose: "Fixing `a.ts`.",
				rest: "It works.",
			});
	});

	test("follows a sentence onto its next line", () => {
		expect(
			replyPurpose(
				"What this session is for: fixing retries for\nexpired cards. The tests pass.\n- One\n",
			),
		).toEqual({
			purpose: "Fixing retries for expired cards.",
			rest: "The tests pass.\n- One",
		});
	});

	test("ends the sentence after an inch mark", () => {
		expect(
			replyPurpose(
				'What this session is for: widen the 12" panel. All tests pass.',
			),
		).toEqual({ purpose: 'Widen the 12" panel.', rest: "All tests pass." });
	});

	test("keeps a line break the reply asks for", () => {
		expect(
			replyPurpose(
				"What this session is for: fix retries. Test results:  \n18 passed.",
			),
		).toEqual({ purpose: "Fix retries.", rest: "Test results:  \n18 passed." });
	});

	test("keeps what curly quotes hold, and the case of iPhone", () => {
		expect(
			replyPurpose(
				"What this session is for: iPhone says “Not sent. Try again.” too often. Fixed.",
			),
		).toEqual({
			purpose: "iPhone says “Not sent. Try again.” too often.",
			rest: "Fixed.",
		});
	});

	test("keeps a quote whole over a line break", () => {
		expect(
			replyPurpose(
				"What this session is for: clarify “Ready.\nWaiting” in the dialog. Fixed.",
			),
		).toEqual({
			purpose: "Clarify “Ready. Waiting” in the dialog.",
			rest: "Fixed.",
		});
	});

	test("ends a heading at its line", () => {
		expect(
			replyPurpose("## What this session is for: Fix retries\nAll 18 pass."),
		).toEqual({ purpose: "Fix retries", rest: "All 18 pass." });
	});

	test("keeps the indent of the code after it", () => {
		expect(
			replyPurpose("What this session is for: retries.\n\n    bun test").rest,
		).toBe("    bun test");
	});

	test("leaves a reply it can't split cleanly", () => {
		for (const reply of [
			"It works.",
			"What this session is for:\n\nDark invoices.",
			"What this session is for: **dark invoices. And charts.**",
			"What this session is for: *fix retries. Then billing.*",
			"What this session is for: _fix retries. Then billing._",
			"What this session is for: the [guide][a]. It works.\n\n[a]: /docs",
			"What this session is for: fix retries\n---\nIt works.",
			"What this session is for: clarify “Ready.\n\nIt works.",
			"```\nWhat this session is for: retries.\n```",
			"One.\nTwo.\nThree.\nWhat this session is for: invoices.",
		])
			expect(replyPurpose(reply)).toEqual({ purpose: "", rest: reply });
	});
});
