import { describe, expect, test } from "bun:test";
import type { DurableEvent } from "@superset/chat/protocol";
import { claudeFile } from "./claudeFile";

let lineCount = 0;
const line = (fields: object) =>
	JSON.stringify({
		uuid: `line-${++lineCount}`,
		timestamp: new Date(1_800_000_000_000 + lineCount * 1000).toISOString(),
		...fields,
	});
const said = (content: unknown, fields: object = {}) =>
	line({ type: "user", message: { role: "user", content }, ...fields });
const answered = (id: string, ...content: object[]) =>
	line({ type: "assistant", message: { id, role: "assistant", content } });
const text = (words: string) => ({ type: "text", text: words });
const bash = (id: string, command: string) => ({
	type: "tool_use",
	id,
	name: "Bash",
	input: { command },
});
const gave = (id: string, output: string) =>
	said([{ type: "tool_result", tool_use_id: id, content: output }], {
		toolUseResult: { stdout: output, stderr: "" },
	});
const turnEnds = () => line({ type: "system", subtype: "turn_duration" });

function read(...lines: string[]): DurableEvent[] {
	const reader = claudeFile.reader({ cwd: "/work" });
	return lines.flatMap((raw) => reader.read(raw, 0));
}
const kindsOf = (events: DurableEvent[]) =>
	events.map((event) => {
		if (event.type === "turn") return `turn ${event.turn.status}`;
		if (event.type !== "item") return event.type;
		const { kind, status } = event.item as { kind: string; status?: string };
		return status ? `${kind} ${status}` : kind;
	});
const words = (events: DurableEvent[]) =>
	events.flatMap((event) =>
		event.type === "item" && event.item.kind === "user_message"
			? (event.item.content as { text: string }[]).map((part) => part.text)
			: [],
	);

describe("claudeFile", () => {
	test("draws a turn from the user's prompt to its end", () => {
		const events = read(
			said("Fix the build"),
			answered("m1", text("Looking.")),
			answered("m1", bash("t1", "make")),
			gave("t1", "ok"),
			answered("m2", text("Fixed.")),
			turnEnds(),
		);
		expect(kindsOf(events)).toEqual([
			"turn running",
			"user_message",
			"agent_message",
			"tool_call running",
			"tool_call completed",
			"agent_message",
			"turn completed",
		]);
	});

	test("ends a turn that wrote no end when the next prompt comes", () => {
		const events = read(
			said("One"),
			answered("m1", text("Done.")),
			said("Two"),
		);
		expect(kindsOf(events).slice(-3)).toEqual([
			"turn completed",
			"turn running",
			"user_message",
		]);
	});

	test("a prompt with no answer before the next one was stopped, back then", () => {
		const events = read(
			said("One"),
			line({
				type: "system",
				subtype: "away_summary",
				timestamp: "2029-01-01T00:00:00.000Z",
			}),
			said("Two", { timestamp: "2030-01-01T00:00:00.000Z" }),
		);
		const [, stopped] = events.flatMap((event) =>
			event.type === "turn" ? [event.turn] : [],
		);
		expect(stopped?.status).toBe("interrupted");
		const { startedAtMs = 0, completedAtMs = 0 } = stopped ?? {};
		expect(completedAtMs - startedAtMs).toBeLessThan(1000);
	});

	test("a shell line isn't a stopped prompt", () => {
		const events = read(said("<bash-input>ls</bash-input>"), said("Next"));
		expect(kindsOf(events)).toContain("turn completed");
	});

	test("marks a stopped turn and the call it was in", () => {
		const events = read(
			said("Go"),
			answered("m1", bash("t1", "sleep 9")),
			said([text("[Request interrupted by user for tool use]")]),
		);
		expect(kindsOf(events).slice(-2)).toEqual([
			"tool_call canceled",
			"turn interrupted",
		]);
	});

	test("keeps a prompt the user queued inside the turn that took it", () => {
		const events = read(
			said("Start"),
			line({
				type: "attachment",
				attachment: {
					type: "queued_command",
					commandMode: "prompt",
					prompt: "Also the tests",
				},
			}),
		);
		expect(words(events)).toEqual(["Start", "Also the tests"]);
		expect(kindsOf(events).filter((kind) => kind === "turn running")).toEqual([
			"turn running",
		]);
	});

	test("shows a command as the user typed it, not what Claude Code wrote for it", () => {
		const events = read(
			said(
				"<command-name>/model</command-name><command-args>opus</command-args>",
			),
			said("<local-command-stdout>Set model</local-command-stdout>"),
			said("Caveat for the model", { isMeta: true }),
			said("The story so far", { isCompactSummary: true }),
		);
		expect(words(events)).toEqual(["/model opus"]);
		expect(kindsOf(events).at(-1)).toBe("turn completed");
	});

	test("shows a long paste without the tags around it", () => {
		const paste = (id: string, words: string) =>
			`\n\n<pasted_content id="${id}">\n${words}\n</pasted_content id="${id}">\n`;
		const events = read(
			said(paste("a3d2", "Line 1\nLine 2")),
			said(`Compare${paste("a3d2", "One")}with${paste("b7", "Two")}`),
			said(paste("c1", "\n  if x:\n    <command-name>/clear</command-name> ")),
			said(paste("c2", "<system-reminder>\nIn a log")),
		);
		expect(words(events)).toEqual([
			"Line 1\nLine 2",
			"Compare\nOne\nwith\nTwo",
			"\n  if x:\n    <command-name>/clear</command-name> ",
			"<system-reminder>\nIn a log",
		]);
	});

	test("keeps a prompt that is only a picture", () => {
		const picture = said([{ type: "image", source: { type: "base64" } }]);
		expect(words(read(picture))).toEqual(["[Image]"]);
		expect(claudeFile.startsTurn(picture)).toBe(true);
	});

	test("notes a compaction, and skips subagent lines and broken ones", () => {
		const events = read(
			line({ type: "system", subtype: "compact_boundary" }),
			said("Inner prompt", { isSidechain: true }),
			'{"type":"user","mess',
		);
		expect(kindsOf(events)).toEqual(["notice"]);
	});

	test("starts a page at a prompt, never at a tool's result", () => {
		expect(claudeFile.startsTurn(said("Hello"))).toBe(true);
		expect(claudeFile.startsTurn(gave("t1", "Hello"))).toBe(false);
		expect(claudeFile.startsTurn(said("note", { isMeta: true }))).toBe(false);
	});
});
