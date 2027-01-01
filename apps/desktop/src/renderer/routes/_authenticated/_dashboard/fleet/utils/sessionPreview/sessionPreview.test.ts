import { describe, expect, test } from "bun:test";
import type { FleetSaid } from "shared/types/fleet-said";
import { sessionCard } from "../sessionCard";
import { sessionPreview } from "./sessionPreview";

const ABOVE =
	"What this session is for: you asked for dark invoices.\nThey're dark now.";

function preview(
	said: Partial<FleetSaid> | null,
	{ name = "Invoices", isChoosing = false, now = 0 } = {},
) {
	const full: FleetSaid | null = said && {
		kind: "stop",
		at: 0,
		line: "",
		asked: "",
		...said,
	};
	const card = sessionCard({
		name,
		rowStage: "running",
		said: full,
		isChoosing,
	});
	return sessionPreview({ name, card, said: full, isChoosing, now });
}

describe("sessionPreview", () => {
	test("a Review has the outcome, its pictures and what nobody checked", () => {
		expect(
			preview({
				line: 'Review: the page "Dark: verify".',
				above: ABOVE,
				unverified: "the printer",
			}),
		).toEqual({
			asked: "You asked for dark invoices.",
			result: "They're dark now.",
			asks: [],
			needs: ["Not tested: the printer"],
			note: "",
			hasPictures: true,
		});
	});

	test("a Quick says what it needs, once", () => {
		const { result, needs } = preview({
			line: "Quick: approve it by 8:30 PM.",
		});
		expect(result).toBe("");
		expect(needs).toEqual(["Approve it by 8:30 PM."]);
	});

	test("a Grill is its questions alone", () => {
		const asks = [{ n: 1, title: "Where", body: "", rec: "Here" }];
		expect(
			preview({ line: "Grill: say yes.", asks, asked: "plan the whole move" }),
		).toMatchObject({ asked: "", result: "", needs: [], asks });
	});

	test("a Done says nothing is left, unless its line does", () => {
		expect(preview({ line: "Done: it is live." }).note).toBe(
			"Nothing left for you.",
		);
		expect(preview({ line: "Done: live, nothing is left." }).note).toBe("");
	});

	test("a working one says what it's doing and when it finishes", () => {
		expect(
			preview(
				{
					kind: "submit",
					line: "Running the tests.",
					asked: "make the invoices dark",
				},
				{
					name: "Invoices 🔴 45m late · done ~6:30",
					now: new Date(2026, 11, 30, 17, 40).getTime(),
				},
			),
		).toMatchObject({
			asked: "You: make the invoices dark",
			result: "Running the tests.",
			note: "Done in ~50m",
			noteTime: "done ~6:30",
		});
	});

	test("the user's words show only when they say what the user asked", () => {
		const askedOf = (asked: string) => preview({ kind: "submit", asked }).asked;
		expect(askedOf("agreed a")).toBe("");
		expect(
			askedOf("Go with your recommendation. (Sent from Fleet's launcher.)"),
		).toBe("");
		expect(
			askedOf("why is this gray here .paradev/attachments/Screenshot_1.png"),
		).toBe("You: why is this gray here");
	});

	test("a choice in the chat or a failure is what it needs", () => {
		expect(
			preview({ line: "Quick: yes?" }, { isChoosing: true }).needs,
		).toEqual(["It's waiting on a choice in the chat"]);
		expect(preview({ kind: "failed" }).needs).toEqual([
			"Stopped on an API error",
		]);
		expect(preview(null).note).toBe("Nothing read from its Mac yet");
	});
});
