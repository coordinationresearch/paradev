import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DurableEvent } from "@superset/chat/protocol";
import { codexFile } from "./codex-file/codexFile";
import {
	type ChatPage,
	type ChatPageRequest,
	lineAt,
	readChatPage,
} from "./readChatPage";
import type { SessionFileFormat } from "./types";

/** "> words" opens a turn, "." ends it, and any other line is a reply. */
const format: SessionFileFormat = {
	harness: "plain",
	startsTurn: (line) => line.startsWith(">"),
	reader: () => {
		let turn: string | null = null;
		const turnEvent = (id: string, status: "running" | "completed") =>
			({ type: "turn", turn: { id, status, startedAtMs: 0 } }) as DurableEvent;
		return {
			read(line) {
				const ended = turn ? [turnEvent(turn, "completed")] : [];
				if (line === ".") {
					turn = null;
					return ended;
				}
				if (line.startsWith(">")) {
					turn = line;
					return [...ended, turnEvent(line, "running")];
				}
				const item = {
					id: line,
					kind: "agent_message" as const,
					text: line,
					startedAtMs: 0,
				};
				return [{ type: "item", item, turnId: turn ?? "none" }];
			},
			loose: () => [],
		};
	},
};

const folder = mkdtempSync(join(tmpdir(), "chat-page-"));
const path = join(folder, "session.jsonl");
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const page = (request: ChatPageRequest, pageBytes = 1000, replayBytes = 1000) =>
	readChatPage({ path, cwd: "/", format, request, pageBytes, replayBytes });
const shown = (events: DurableEvent[] = []) =>
	events.map((event) => {
		if (event.type === "turn") return `${event.turn.id} ${event.turn.status}`;
		return event.type === "item" ? event.item.id : event.type;
	});

const newerThan = ({ start, turn, end, loose }: ChatPage) =>
	({ kind: "newer", start, turn, end, loose }) as const;

describe("readChatPage", () => {
	beforeEach(() => writeFileSync(path, "> a\none\n> b\ntwo\n"));

	test("gives only what was written since, and nothing when nothing was", () => {
		const first = page({ kind: "latest" });
		if (!first) throw new Error("no page");
		const newer = newerThan(first);
		expect(page(newer)).toBeNull();
		appendFileSync(path, "three\n.\n");
		expect(shown(page(newer)?.events)).toEqual(["three", "> b completed"]);
	});

	test("leaves a line that is still being written for the next read", () => {
		const first = page({ kind: "latest" });
		if (!first) throw new Error("no page");
		const newer = newerThan(first);
		appendFileSync(path, "thr");
		expect(page(newer)).toBeNull();
		appendFileSync(path, "ee\n");
		expect(shown(page(newer)?.events)).toEqual(["three"]);
	});

	test("reads a long turn's first line and its end, and starts over past that", () => {
		const first = page({ kind: "latest" });
		if (!first) throw new Error("no page");
		const newer = newerThan(first);
		appendFileSync(path, "x\n.\n");
		const next = page(newer, 1000, 5);
		expect(shown(next?.events)).toEqual(["x", "> b completed"]);
		expect(next?.isFresh).toBe(false);
		appendFileSync(path, "> c\nfour\n");
		expect(page(newer, 10, 5)?.isFresh).toBe(true);
	});

	test("pages back a turn at a time, each with its end", () => {
		const last = page({ kind: "latest" }, 10);
		expect(shown(last?.events)).toEqual(["> b running", "two"]);
		expect(last?.hasOlder).toBe(true);
		const older = page(
			{ kind: "older", before: last?.start ?? 0, loose: [] },
			10,
		);
		expect(shown(older?.events)).toEqual([
			"> a running",
			"one",
			"> a completed",
		]);
		expect(older?.hasOlder).toBe(false);
	});

	test("starts over when the file is shorter than what was read", () => {
		const latest = page({
			kind: "newer",
			start: 500,
			turn: 500,
			end: 900,
			loose: [],
		});
		expect(latest?.isFresh).toBe(true);
		expect(shown(latest?.events)).toContain("> a running");
	});

	test("a line longer than the largest page doesn't hide what came before it", () => {
		writeFileSync(path, `> a\none\n${"x".repeat(200)}\n`);
		const last = readChatPage({
			path,
			cwd: "/",
			format,
			request: { kind: "latest" },
			pageBytes: 10,
			maxPageBytes: 40,
		});
		expect(shown(last?.events)).toContain("one");
	});
});

describe("a Codex command that ends in a later turn", () => {
	const at = (second: number, type: string, payload: object) =>
		`${JSON.stringify({ timestamp: new Date(second * 1000).toISOString(), type, payload })}\n`;
	const task = (second: number, type: string, turn_id: string) =>
		at(second, "event_msg", { type, turn_id });
	const turnA =
		task(1, "task_started", "a") +
		at(2, "response_item", {
			type: "custom_tool_call",
			call_id: "call-1",
			name: "exec",
			input: 'text(await tools.exec_command({cmd:"bun run dev"}))',
		}) +
		at(3, "response_item", {
			type: "custom_tool_call_output",
			call_id: "call-1",
			output: 'Script completed\nOutput:\n{"session_id":4821}',
		}) +
		task(4, "task_complete", "a");
	const turnB = task(5, "task_started", "b");
	const ended = at(9, "event_msg", {
		type: "item_completed",
		turn_id: "a",
		started_at_ms: 2500,
		completed_at_ms: 9000,
		item: {
			type: "CommandExecution",
			id: "exec-1",
			command: ["/bin/zsh", "-lc", "bun run dev"],
			cwd: "/",
			status: "failed",
			aggregated_output: "",
			exit_code: 1,
		},
	});
	const read = (request: ChatPageRequest) => {
		const answer = readChatPage({
			path,
			cwd: "/",
			format: codexFile,
			request,
			pageBytes: 10,
		});
		if (!answer) throw new Error("no page");
		return answer;
	};
	const commands = ({ events }: ChatPage) =>
		events.flatMap((event) =>
			event.type === "item"
				? [
						{
							turnId: event.turnId,
							id: event.item.id,
							status: event.item.status,
						},
					]
				: [],
		);
	const failed = { turnId: "a", id: "call-1", status: "failed" };

	test("gets its result in its own row when a poll reads it", () => {
		writeFileSync(path, turnA);
		const first = read({ kind: "latest" });
		appendFileSync(path, turnB);
		const second = read(newerThan(first));
		appendFileSync(path, ended);
		const third = { ...second, start: first.start };
		expect(commands(read(newerThan(third)))).toEqual([failed]);
	});

	test("waits for the page with its call", () => {
		writeFileSync(path, turnA + turnB + ended);
		const last = read({ kind: "latest" });
		expect(commands(last)).toEqual([]);
		const { start: before, loose } = last;
		const older = read({ kind: "older", before, loose });
		expect(commands(older).at(-1)).toEqual(failed);
	});
});

test("a line is read only from its own file, and only up to a size", () => {
	writeFileSync(path, "one\nlonger line\n");
	const place = { at: 4, isFile: () => true, maxBytes: 12 };
	expect(lineAt(path, place)).toBe("longer line");
	expect(lineAt(path, { ...place, maxBytes: 11 })).toBeNull();
	expect(lineAt(path, { ...place, isFile: () => false })).toBeNull();
	expect(lineAt(join(folder, "gone.jsonl"), place)).toBeNull();
});
