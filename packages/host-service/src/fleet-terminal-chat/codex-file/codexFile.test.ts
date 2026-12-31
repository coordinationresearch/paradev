import { describe, expect, test } from "bun:test";
import type { DurableEvent, ToolCall } from "@superset/chat/protocol";
import { MAX_FIELD_CHARS } from "../clipEvent";
import { codexFile } from "./codexFile";

const START = Date.parse("2026-01-05T10:00:00.000Z");
const TURN = "turn-a";

function line(second: number, type: string, payload: object): string {
	const timestamp = new Date(START + second * 1000).toISOString();
	return JSON.stringify({ timestamp, ordinal: second, type, payload });
}

const taskStarted = (second: number, turn_id = TURN, root_turn_id = turn_id) =>
	line(second, "event_msg", { type: "task_started", turn_id, root_turn_id });

const taskComplete = (second: number, turn_id = TURN, more: object = {}) =>
	line(second, "event_msg", { type: "task_complete", turn_id, ...more });

const completed = (
	second: number,
	item: object,
	{ from = second, turn_id = TURN } = {},
) =>
	line(second, "event_msg", {
		type: "item_completed",
		turn_id,
		item,
		started_at_ms: START + from * 1000,
		completed_at_ms: START + second * 1000,
	});

const command = (id: string, script: string, more: object = {}) => ({
	type: "CommandExecution",
	id,
	command: ["/bin/zsh", "-lc", script],
	cwd: "/repo",
	parsed_cmd: [{ type: "unknown", cmd: script }],
	status: "completed",
	aggregated_output: "ok\n",
	exit_code: 0,
	duration: { secs: 1, nanos: 500_000_000 },
	...more,
});

const script = (second: number, call_id: string, input: string) =>
	line(second, "response_item", {
		type: "custom_tool_call",
		id: `ctc-${call_id}`,
		call_id,
		name: "exec",
		input,
	});

const scriptOutput = (second: number, call_id: string, ...texts: string[]) =>
	line(second, "response_item", {
		type: "custom_tool_call_output",
		call_id,
		output: [
			"Script completed\nWall time 0.1 seconds\nOutput:\n",
			...texts,
		].map((text) => ({ type: "input_text", text })),
	});

function read(...lines: string[]): DurableEvent[] {
	const reader = codexFile.reader({ cwd: "/repo" });
	return lines.flatMap((each, at) => reader.read(each, at));
}

/** What the chat holds after the lines: the last version of each item and turn. */
function chat(...lines: string[]) {
	const items = new Map<string, ToolCall>();
	const turns = new Map<string, unknown>();
	for (const event of read(...lines)) {
		if (event.type === "item") items.set(event.item.id, event.item as ToolCall);
		if (event.type === "turn") turns.set(event.turn.id, event.turn);
	}
	return { items: [...items.values()], turns: [...turns.values()] };
}

describe("codexFile", () => {
	test("a prompt comes from its finished item, without the setup sent as the user's words", () => {
		const message = (text: string) =>
			line(1, "response_item", {
				type: "message",
				role: "user",
				content: [{ type: "input_text", text }],
			});
		const { items } = chat(
			taskStarted(0),
			message("# AGENTS.md instructions\nUse tabs."),
			message("Rename the button"),
			completed(1, {
				type: "UserMessage",
				id: "user-1",
				content: [{ type: "text", text: "Rename the button" }],
			}),
		);
		expect(items).toEqual([
			expect.objectContaining({
				id: "user-1",
				kind: "user_message",
				content: [{ type: "text", text: "Rename the button" }],
			}),
		]);
	});

	test("a message Fleet sent is a notice, and an answer loses the note on its question", () => {
		const said = (id: string, text: string) =>
			completed(1, {
				type: "UserMessage",
				id,
				content: [{ type: "text", text }],
			});
		const { items } = chat(
			taskStarted(0),
			said(
				"user-1",
				"Main moved.\nMerge it. (Sent by ~/Desktop/Agents/session-watch.)",
			),
			said("user-2", "Auto-advanced by Fleet, not the user: say build"),
			said(
				"user-3",
				'Yes\n\n(This answers "Ship it?". If the user has written since, or the work has moved on, ignore this.)',
			),
		);
		expect(
			items.map((item) => ("text" in item ? item.text : item.content)),
		).toEqual([
			"Message from Fleet: Main moved. Merge it.",
			"Auto-advanced by Fleet: say build",
			[{ type: "text", text: "Yes" }],
		]);
	});

	test("replies and thoughts come once each, and an empty thought is left out", () => {
		const { items } = chat(
			taskStarted(0),
			completed(1, {
				type: "Reasoning",
				id: "rs-1",
				summary_text: [],
				raw_content: [],
			}),
			completed(2, {
				type: "Reasoning",
				id: "rs-2",
				summary_text: ["Reading the form"],
				raw_content: [],
			}),
			completed(3, {
				type: "AgentMessage",
				id: "msg-1",
				content: [{ type: "Text", text: "Done." }],
			}),
			line(3, "response_item", {
				type: "message",
				id: "msg-1",
				role: "assistant",
				content: [{ type: "output_text", text: "Done." }],
			}),
		);
		expect(items).toMatchObject([
			{ id: "rs-2", kind: "reasoning", text: "Reading the form" },
			{ id: "msg-1", kind: "agent_message", text: "Done." },
		]);
	});

	test("a turn runs, then ends as completed, interrupted or failed", () => {
		const { turns } = chat(
			taskStarted(0, "one"),
			taskComplete(4, "one"),
			taskStarted(10, "two"),
			line(12, "event_msg", {
				type: "turn_aborted",
				turn_id: "two",
				reason: "interrupted",
			}),
			taskStarted(20, "three"),
			taskComplete(21, "three", { error: { message: "connection lost" } }),
			taskStarted(30, "four"),
		);
		expect(turns).toEqual([
			{
				id: "one",
				status: "completed",
				startedAtMs: START,
				completedAtMs: START + 4000,
			},
			expect.objectContaining({ id: "two", status: "interrupted" }),
			expect.objectContaining({
				id: "three",
				status: "failed",
				error: { message: "connection lost" },
			}),
			{ id: "four", status: "running", startedAtMs: START + 30_000 },
		]);
	});

	test("a new turn closes one that never ended, at the last line it wrote", () => {
		const { items, turns } = chat(
			taskStarted(0, "one"),
			script(1, "call-1", "text(await tools.exec_command({cmd:`sleep 60`}))"),
			line(3, "event_msg", { type: "token_count" }),
			taskStarted(50, "two"),
		);
		expect(turns[0]).toMatchObject({
			status: "interrupted",
			completedAtMs: START + 3000,
		});
		expect(items[0]?.status).toBe("canceled");
	});

	test("a review's turn ends with the turn around it", () => {
		const { items, turns } = chat(
			taskStarted(0, "review", "around"),
			completed(
				5,
				{
					type: "AgentMessage",
					id: "msg-1",
					content: [{ type: "Text", text: "No findings." }],
				},
				{ turn_id: "around" },
			),
			taskComplete(6, "around"),
		);
		expect(items).toHaveLength(1);
		expect(turns).toEqual([
			expect.objectContaining({ id: "review", status: "completed" }),
		]);
	});

	test("a script's command runs under the call's id, and its finished item takes the row", () => {
		const lines = [
			taskStarted(0),
			script(1, "call-1", "await eval(load('run'))(`bun test`, 1000)"),
		];
		expect(chat(...lines).items).toMatchObject([
			{ id: "call-1", status: "running", title: "bun test" },
		]);

		const { items } = chat(
			...lines,
			completed(4, command("exec-1", "bun test"), { from: 2 }),
			completed(5, command("exec-2", "git status"), { from: 4 }),
			scriptOutput(6, "call-1", "ok"),
		);
		expect(items).toMatchObject([
			{
				id: "call-1",
				status: "completed",
				content: [{ type: "terminal", command: "bun test", output: "ok\n" }],
			},
			{ id: "exec-2", status: "completed", title: "git status" },
		]);
	});

	test("a command that outlives its script stays running until its item, past the turn's end", () => {
		const lines = [
			taskStarted(0),
			script(
				1,
				"call-1",
				'text(await tools.exec_command({cmd:"bun run dev"}))',
			),
			scriptOutput(3, "call-1", '{"session_id":4821,"output":"starting"}'),
		];
		expect(chat(...lines).items[0]?.status).toBe("running");

		const { items } = chat(
			...lines,
			script(
				4,
				"call-2",
				'text(await tools.write_stdin({session_id:4821,chars:""}))',
			),
			scriptOutput(5, "call-2", "still going"),
			taskComplete(6),
			completed(
				9,
				command("exec-1", "bun run dev", { status: "failed", exit_code: 1 }),
				{
					from: 2,
				},
			),
		);
		expect(items).toMatchObject([
			{ id: "call-1", status: "failed", content: [{ exitCode: 1 }] },
		]);
	});

	test("a command that outlives its turn still runs after it", () => {
		const { items } = chat(
			taskStarted(0),
			script(
				1,
				"call-1",
				'text(await tools.exec_command({cmd:"bun run dev"}))',
			),
			scriptOutput(3, "call-1", '{"session_id":4821,"output":"starting"}'),
			taskComplete(4),
			taskStarted(5, "turn-b"),
		);
		expect(items).toMatchObject([{ id: "call-1", status: "running" }]);
	});

	test("a patch shows its diff while it runs and once it is done", () => {
		const patch =
			"*** Begin Patch\n*** Update File: /repo/src/a.ts\n@@\n-const a = 1;\n+const a = 2;\n*** End Patch";
		const lines = [
			taskStarted(0),
			script(1, "call-1", `text(await tools.apply_patch(\`${patch}\`))`),
		];
		const content = [
			{ type: "diff", path: "src/a.ts", oldText: "const a = 1;\n" },
		];
		expect(chat(...lines).items).toMatchObject([
			{ id: "call-1", status: "running", content },
		]);

		const { items } = chat(
			...lines,
			completed(2, {
				type: "FileChange",
				id: "exec-1",
				status: "completed",
				changes: {
					"/repo/src/a.ts": {
						type: "update",
						unified_diff: "@@ -1 +1 @@\n-const a = 1;\n+const a = 2;\n",
						move_path: null,
					},
				},
			}),
		);
		expect(items).toMatchObject([
			{ id: "call-1", status: "completed", title: "Edited src/a.ts", content },
		]);
	});

	test("an MCP call keeps its text and drops its picture's bytes", () => {
		const { items } = chat(
			taskStarted(0),
			completed(2, {
				type: "McpToolCall",
				id: "exec-1",
				server: "atlas",
				tool: "lookup",
				arguments: { city: "Oslo" },
				status: "completed",
				result: {
					content: [
						{ type: "text", text: "59.9 N" },
						{ type: "image", data: "aGVsbG8=", mimeType: "image/png" },
					],
				},
			}),
		);
		expect(items).toMatchObject([
			{
				mcpServer: { name: "atlas", tool: "lookup" },
				content: [{ text: "59.9 N" }, { text: "[image]" }],
			},
		]);
		expect(JSON.stringify(items)).not.toContain("aGVsbG8=");
	});

	test("a web search and a compaction are shown", () => {
		const { items } = chat(
			taskStarted(0),
			completed(1, {
				type: "Extension",
				kind: "web.search",
				id: "exec-1",
				query: "tide tables",
			}),
			completed(2, { type: "ContextCompaction", id: "compact-1" }),
		);
		expect(items).toMatchObject([
			{ kind: "tool_call", title: "Searched the web for tide tables" },
			{ kind: "notice", noticeKind: "compaction" },
		]);
	});

	test("a long output keeps its end", () => {
		const { items } = chat(
			taskStarted(0),
			completed(
				1,
				command("exec-1", "seq", {
					aggregated_output: `${"x".repeat(MAX_FIELD_CHARS)}the end`,
				}),
			),
		);
		const [terminal] = items[0]?.content ?? [];
		if (terminal?.type !== "terminal") throw new Error("no terminal");
		expect(terminal.output).toHaveLength(MAX_FIELD_CHARS);
		expect(terminal.output.endsWith("the end")).toBe(true);
		expect(terminal.truncated).toBe(true);
	});

	test("an older rollout's command, with no finished item, is read from its call", () => {
		const { items } = chat(
			taskStarted(0),
			line(1, "response_item", {
				type: "function_call",
				call_id: "call-1",
				name: "shell",
				arguments: JSON.stringify({ command: ["bash", "-lc", "make"] }),
			}),
			line(2, "response_item", {
				type: "function_call_output",
				call_id: "call-1",
				output: JSON.stringify({
					output: "no rule",
					metadata: { exit_code: 2 },
				}),
			}),
		);
		expect(items).toMatchObject([
			{
				status: "failed",
				content: [{ command: "make", output: "no rule", exitCode: 2 }],
			},
		]);
	});

	test("ids an older Codex counted anew after a resume stay apart", () => {
		const reply = (second: number, turn_id: string) =>
			completed(
				second,
				{
					type: "AgentMessage",
					id: "item-1",
					content: [{ type: "Text", text: "Hi" }],
				},
				{ turn_id },
			);
		const { items } = chat(
			taskStarted(0, "one"),
			reply(1, "one"),
			taskStarted(2, "two"),
			reply(3, "two"),
		);
		expect(items).toHaveLength(2);
	});

	test("only a task's start begins a page, and a broken line adds nothing", () => {
		const quoted = completed(1, command("exec-1", `rg '${taskStarted(0)}'`));
		expect(codexFile.startsTurn(taskStarted(0))).toBe(true);
		expect(codexFile.startsTurn(quoted)).toBe(false);
		expect(read("", "{", taskStarted(0).slice(0, 120), "null")).toEqual([]);
	});
});
