import { describe, expect, test } from "bun:test";
import type { FleetSaid } from "shared/types/fleet-said";
import { sessionCard } from "./sessionCard";

const said = (line: string, more: Partial<FleetSaid> = {}): FleetSaid => ({
	kind: "stop",
	at: 1,
	line,
	asked: "",
	...more,
});
const ask = (n: number, rec = "Yes.") => ({
	n,
	title: `Question ${n}`,
	body: "Which?",
	rec,
});

describe("sessionCard", () => {
	test("a Grill shows its questions, not its closing line", () => {
		const card = sessionCard({
			name: "🧭 Harness ⏳ 3h",
			rowStage: "grill",
			said: said("Grill: answer Q1 and Q2, or say yes.", {
				asks: [ask(1), ask(2)],
			}),
		});
		expect(card).toMatchObject({
			title: "2 questions",
			time: "waiting 3h",
			text: "",
			quick: { label: "Yes to all", text: "Yes" },
		});
		expect(card.asks).toHaveLength(2);
	});

	test("the reply above its closing line shows, unless questions stand in for it", () => {
		const above = (line: string, more: Partial<FleetSaid> = {}) =>
			sessionCard({
				name: "X",
				rowStage: "quick",
				said: said(line, { above: "It took **3 s**.\n• Dates sort.", ...more }),
			}).above;
		expect(above("Quick: send it? Say yes.")).toBe(
			"It took 3 s.\n• Dates sort.",
		);
		expect(above("Grill: answer Q1, or say yes.", { asks: [ask(1)] })).toBe("");
		expect(above("", { kind: "failed" })).toBe("");
	});

	test("a Quick offers Yes only where yes answers it", () => {
		const quick = (line: string) =>
			sessionCard({ name: "X ⏳ 4m", rowStage: "quick", said: said(line) })
				.quick;
		expect(quick("Quick: post it? Say yes.")?.label).toBe("Yes");
		expect(quick('Quick: say "sweep" or "leave".')).toBeNull();
		expect(quick("Quick: was it there yesterday?")).toBeNull();
	});

	test("a turn that runs is Working, whatever its folder still says", () => {
		expect(
			sessionCard({
				name: "X ⏳ 3h",
				rowStage: "grill",
				said: said("Reading the tests.", { kind: "submit", asked: "yes" }),
			}),
		).toMatchObject({
			stage: "running",
			title: "Working",
			time: "",
			quick: null,
			canReply: false,
			asked: "yes",
		});
	});

	test.each([
		["X 🟢 40m · done ~1:00", "done in ~50m", "onTime"],
		["X 🟢 40m · done ~11:50", "40m left", "onTime"],
		["X 🟢 40m", "40m left", "onTime"],
		["X 🔴 8m late · done ~1:00", "8m late", "late"],
		["X ⚠️ limit", "usage limit", "soon"],
		["X", "", "waited"],
	] as const)("%s says %p", (name, time, tone) => {
		expect(
			sessionCard({
				name,
				rowStage: "running",
				said: said("Running until 1:00: tests."),
				now: new Date(2026, 11, 30, 0, 10).getTime(),
			}),
		).toMatchObject({ time, tone });
	});

	test("an agent that stopped on an error can be told to go on", () => {
		expect(
			sessionCard({
				name: "X",
				rowStage: "running",
				said: said("", { kind: "failed" }),
			}),
		).toMatchObject({ title: "Stopped", canReply: true, quick: null });
	});

	test("a Grill whose questions couldn't be read offers no Yes", () => {
		expect(
			sessionCard({
				name: "X ⏳ 3h",
				rowStage: "grill",
				said: said("Grill: answer Q1 and Q2, or say yes."),
			}),
		).toMatchObject({ title: "Grill", quick: null, canReply: true });
	});

	test.each([
		["one in the middle is missing", "Grill: Q1 to Q3, or yes.", [1, 3]],
		["the last is missing", "Grill: Q1 to Q3, or yes.", [1, 2]],
		["the first is missing", "Grill: Q1 to Q3, or yes.", [2, 3]],
	])("no Yes to all when %s", (_, line, numbers) => {
		const card = sessionCard({
			name: "X ⏳ 3h",
			rowStage: "grill",
			said: said(line, { asks: numbers.map((n) => ask(n)) }),
		});
		expect(card).toMatchObject({ quick: null, canReply: true });
		expect(card.text).not.toBe("");
	});

	test("a second round keeps its numbers and takes a Yes", () => {
		expect(
			sessionCard({
				name: "X ⏳ 3h",
				rowStage: "grill",
				said: said("Grill: answer Q5 and Q6, or say yes.", {
					asks: [ask(5), ask(6)],
				}),
			}),
		).toMatchObject({ quick: { label: "Yes to all" }, text: "" });
	});

	test("a choice in the chat can't be answered with text", () => {
		expect(
			sessionCard({
				name: "X ⏳ 3h",
				rowStage: "quick",
				said: said("Quick: post it? Say yes."),
				isChoosing: true,
			}),
		).toMatchObject({
			text: "It's waiting on a choice in the chat",
			quick: null,
			canReply: false,
		});
	});

	test("while its Mac doesn't answer, the card takes no answer", () => {
		expect(
			sessionCard({
				name: "X ⏳ 3h",
				rowStage: "quick",
				said: said("Quick: post it? Say yes."),
				isReachable: false,
			}),
		).toMatchObject({
			text: "Post it? Say yes.",
			quick: null,
			canReply: false,
		});
	});

	test("with nothing read from its Mac, the card offers no reply", () => {
		expect(
			sessionCard({ name: "X ⏳ 3h", rowStage: "review", said: null }),
		).toMatchObject({ title: "Review", canReply: false, quick: null });
	});
});
