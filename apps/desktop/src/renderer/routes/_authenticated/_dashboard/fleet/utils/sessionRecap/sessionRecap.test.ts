import { describe, expect, test } from "bun:test";
import type { FleetSaid } from "shared/types/fleet-said";
import { sessionRecap } from "./sessionRecap";

const recap = (above: string, kind: FleetSaid["kind"] = "stop") =>
	sessionRecap({ kind, at: 0, line: "Done: it is live.", asked: "", above });

describe("sessionRecap", () => {
	test("reads what the user asked, then the next paragraph's first sentence", () => {
		expect(
			recap(
				'What this session is for: you asked for dark invoices. I read "in voice" as invoice.\n**They\'re dark now.** The chart too.\n• **Chart:** the labels are lighter.',
			),
		).toEqual({
			asked: "You asked for dark invoices.",
			result: "They're dark now.",
		});
	});

	test("takes the outcome from the same paragraph when a list follows", () => {
		expect(
			recap(
				"**What this session is for:** you asked why totals are off. You also asked for a test. They add up now.\n• **Cause:** rounding.",
			),
		).toEqual({
			asked: "You asked why totals are off.",
			result: "They add up now.",
		});
	});

	test("skips a line that leads into a list", () => {
		expect(
			recap(
				"What this session is for: you asked for a mock.\n**Done:** three are on the page:\nA is first.",
			).result,
		).toBe("");
	});

	test("keeps a full stop inside quotes in its sentence", () => {
		expect(
			recap(
				'What this session is for: you sent a "Not sent. Try again." notice. It is gone.',
			),
		).toEqual({
			asked: 'You sent a "Not sent. Try again." notice.',
			result: "It is gone.",
		});
	});

	test("reads on past quotes that end on a question mark", () => {
		expect(
			recap(
				'What this session is for: you wanted a new line.\n\nThe "Need another?" line is on the page. It has a photo.',
			).result,
		).toBe('The "Need another?" line is on the page.');
	});

	test("says nothing for a reply without the line, or a turn that runs", () => {
		const none = { asked: "", result: "" };
		expect(recap("Both headers are live.")).toEqual(none);
		expect(recap("What this session is for: you asked.", "submit")).toEqual(
			none,
		);
	});
});
