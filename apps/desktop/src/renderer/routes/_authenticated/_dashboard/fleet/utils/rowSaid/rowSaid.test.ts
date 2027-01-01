import { expect, test } from "bun:test";
import type { FleetAsk, FleetSaid } from "shared/types/fleet-said";
import { rowSaid } from "./rowSaid";

const ask = (n: number, title: string, body = ""): FleetAsk => ({
	n,
	title,
	body,
	rec: "Yes",
});
const said = (line: string, more: Partial<FleetSaid> = {}): FleetSaid => ({
	kind: "stop",
	at: 0,
	line,
	asked: "",
	...more,
});
const lineOf = (from: FleetSaid | null, isChoosing = false) =>
	rowSaid({ name: "✋ 🧾 Invoices", stage: "quick", said: from, isChoosing });

test.each([
	["nothing read", null, ""],
	[
		"a closing line, without its stage",
		said("Quick: round only the total?"),
		"Round only the total?",
	],
	[
		"one question, in full",
		said("Quick: answer Q1.", {
			asks: [ask(1, "Rounding", "Round **each line**, or the total?")],
		}),
		"Round each line, or the total?",
	],
	[
		"several questions, by name",
		said("Grill: answer Q1 and Q2.", {
			asks: [ask(1, "Rounding"), ask(2, "Tax")],
		}),
		"2 questions: Rounding, Tax",
	],
	[
		"a running turn's newest words",
		said("Reading the invoices", { kind: "submit" }),
		"Reading the invoices",
	],
	[
		"a turn that failed",
		said("", { kind: "failed" }),
		"Stopped on an API error",
	],
])("says %s", (_, from, line) => {
	expect(lineOf(from)).toBe(line);
});

test("a choice in the chat comes first", () => {
	expect(lineOf(said("Running until 2:10: tests"), true)).toBe(
		"It's waiting on a choice in the chat",
	);
});
