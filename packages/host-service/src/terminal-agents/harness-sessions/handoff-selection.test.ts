import { describe, expect, test } from "bun:test";
import { TRANSCRIPT_TRUNCATION_NOTICE } from "@superset/shared/session-handoff";
import { toCommandTurn } from "./command-turn";
import type { ConversationTurn } from "./conversation";
import { selectHandoffText } from "./handoff-selection";
import type { HarnessTurn } from "./types";

const BUDGET = 6_000;
const user = (text: string): ConversationTurn => ({ kind: "user", text });
const assistant = (text: string): HarnessTurn => ({ kind: "assistant", text });
const chatter = (count: number) =>
	Array.from({ length: count }, (_, i) =>
		assistant(`step ${i} ${"x".repeat(200)}`),
	);
const select = (turns: HarnessTurn[], maxChars = BUDGET) =>
	selectHandoffText({ turns, reachedStart: true }, maxChars);

describe("selectHandoffText", () => {
	test("hands over a session that fits whole, with no gap marked", () => {
		expect(select([user("rename it"), assistant("done")])).toBe(
			"User: rename it\n\nAssistant: done",
		);
	});

	test("keeps the first request and latest instruction behind a long run of replies", () => {
		const text = select([
			user("build the importer"),
			...chatter(100),
			user("skip the CSV path"),
			...chatter(100),
			assistant("importer done, tests left"),
		]);

		expect(text.length).toBeLessThanOrEqual(BUDGET);
		const at = [
			"User: build the importer",
			TRANSCRIPT_TRUNCATION_NOTICE,
			"User: skip the CSV path",
			"Assistant: importer done, tests left",
		].map((part) => text.indexOf(part));
		expect(at).not.toContain(-1);
		expect(at).toEqual([...at].sort((a, b) => a - b));
		expect(text.split(TRANSCRIPT_TRUNCATION_NOTICE)).toHaveLength(3);
	});

	test("adds the last command and the edited files, newest first", () => {
		const text = select([
			user("fix the parser"),
			{ kind: "edit", path: "/a.ts" },
			{ kind: "edit", path: "/b.ts" },
			{ kind: "edit", path: "/a.ts" },
			{ kind: "command", command: "ls", output: "a", failed: false },
			{ kind: "command", command: "bun test", output: "1 fail", failed: true },
		]);

		expect(text).toBe(
			"User: fix the parser\n\nFiles edited, newest first:\n/a.ts\n/b.ts\n\nLast command (failed): bun test\n1 fail",
		);
	});

	test("marks a cut command, a cut output and a cut file list", () => {
		const text = select(
			[
				user("fix it"),
				...Array.from(
					{ length: 21 },
					(_, i): HarnessTurn => ({ kind: "edit", path: `/${i}.ts` }),
				),
				toCommandTurn("c".repeat(600), "o".repeat(3_000), false),
			],
			60_000,
		);
		expect(text).toContain("/1.ts\n[older edits omitted]");
		expect(text).toContain("ccc [rest of the command omitted]\n");
		expect(text).toContain("[start of the output omitted]\nooo");
	});

	test("puts a first request read from the head of the file before the gap", () => {
		const turns = [user("now the docs"), assistant("docs done")];
		expect(
			selectHandoffText(
				{ turns, reachedStart: false, firstRequest: user("build it") },
				BUDGET,
			),
		).toBe(
			`User: build it\n\n${TRANSCRIPT_TRUNCATION_NOTICE}\n\nUser: now the docs\n\nAssistant: docs done`,
		);
	});

	test("keeps both ends of a message too long to send whole", () => {
		const text = select([
			user(`START ${"p".repeat(BUDGET * 2)} END`),
			assistant("ok"),
		]);
		expect(text).toContain("User: START");
		expect(text).toContain("[middle of this message omitted]");
		expect(text).toContain(" END");
	});

	test("marks newest turns that did not fit", () => {
		const text = select(
			[
				user("f".repeat(3_000)),
				user("a".repeat(3_000)),
				assistant("b".repeat(3_000)),
				{
					kind: "command",
					command: "ls",
					output: "d".repeat(900),
					failed: false,
				},
				{ kind: "notice", text: "c".repeat(3_000) },
			],
			1_000,
		);
		expect(text).toContain("bbb");
		expect(text).not.toContain("ccc");
		expect(text).toContain(
			`${TRANSCRIPT_TRUNCATION_NOTICE}\n\nLast command: ls`,
		);
	});

	test("never cuts an emoji in half", () => {
		for (const pad of ["", "x"]) {
			const text = select([user(pad + "🚢".repeat(5_000)), assistant("ok")]);
			expect(Buffer.from(text).toString()).toBe(text);
		}
	});

	test("never exceeds the budget or answers empty, however small it is", () => {
		const turns = [user("start"), ...chatter(50), user("go on")];
		for (const maxChars of [1, 50, 150, 400, 1_000]) {
			const text = select(turns, maxChars);
			expect(text.length).toBeLessThanOrEqual(maxChars);
			expect(text.length).toBeGreaterThan(0);
		}
	});
});
