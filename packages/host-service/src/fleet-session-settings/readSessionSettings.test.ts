import { describe, expect, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { claudeSettings, claudeWindow } from "./claudeSettings";
import { codexSettings } from "./codexSettings";
import { linesFromEnd } from "./linesFromEnd";

const T = "2026-01-05T10:00:00.000Z";
const LATER = "2026-01-05T10:01:00.000Z";
const reply = (model: string, tokens: number, more = {}) =>
	JSON.stringify({
		type: "assistant",
		timestamp: T,
		effort: "high",
		message: {
			model,
			usage: {
				input_tokens: 2,
				cache_creation_input_tokens: 8,
				cache_read_input_tokens: tokens - 10,
				output_tokens: 500,
			},
		},
		...more,
	});
const mode = (permissionMode: string) =>
	JSON.stringify({ type: "permission-mode", permissionMode });
const printed = (words: string) =>
	JSON.stringify({
		type: "user",
		timestamp: LATER,
		message: {
			content: `<local-command-stdout>${words}</local-command-stdout>`,
		},
	});

describe("claudeSettings", () => {
	test("takes them from the last reply, which a subagent's isn't", () => {
		expect(
			claudeSettings(
				[
					reply("claude-haiku-5-5", 900, { isSidechain: true }),
					reply("claude-opus-5-6", 102_000),
					mode("auto"),
					mode("plan"),
				],
				300_000,
			),
		).toEqual({
			model: "claude-opus-5-6",
			effort: "high",
			permission: "auto",
			at: Date.parse(T),
			contextUsed: 102_000,
			contextSize: 300_000,
		});
	});

	test("takes a change made since", () => {
		const lines = [reply("claude-opus-5-6", 50_000), mode("auto")];
		expect(
			claudeSettings(
				[
					printed(
						"Set model to `Haiku 5.5` for this session only with `xhigh` effort",
					),
					...lines,
				],
				null,
			),
		).toMatchObject({
			model: "claude-haiku-5-5",
			effort: "xhigh",
			at: Date.parse(LATER),
		});
		expect(
			claudeSettings(
				[printed("Set effort level to max (this session only): …"), ...lines],
				null,
			),
		).toMatchObject({ model: "claude-opus-5-6", effort: "max" });
	});

	test("a compacted chat has what was left", () => {
		const compacted = JSON.stringify({
			type: "system",
			subtype: "compact_boundary",
			compactMetadata: { preTokens: 254_089, postTokens: 40_854 },
		});
		expect(
			claudeSettings(
				[compacted, reply("claude-opus-5-6", 254_089), mode("auto")],
				null,
			),
		).toMatchObject({ contextUsed: 40_854, contextSize: 1_000_000 });
	});

	test("isn't fooled by a tool that printed the same words", () => {
		const quote = JSON.stringify({
			type: "user",
			message: { content: [{ content: printed("Set model to `Fable 5.2`") }] },
		});
		expect(
			claudeSettings(
				[quote, reply("claude-opus-5-6", 50_000), mode("auto")],
				null,
			),
		).toMatchObject({ model: "claude-opus-5-6" });
	});
});

test.each([
	["claude-fable-5-2", 1_000_000],
	["claude-opus-4-7", 1_000_000],
	["claude-opus-4-6", 200_000],
	["claude-opus-4-6[1m]", 1_000_000],
	["claude-sonnet-5", 1_000_000],
	["claude-haiku-4-5-20251001", 200_000],
])("%s has a window of %d", (model, size) => {
	expect(claudeWindow(model)).toBe(size);
});

describe("codexSettings", () => {
	const row = (type: string, payload: object) =>
		JSON.stringify({ timestamp: T, type, payload });
	const tokens = row("event_msg", {
		type: "token_count",
		info: {
			last_token_usage: { total_tokens: 22_601 },
			model_context_window: 258_400,
		},
	});
	const applied = (settings: object) =>
		row("event_msg", {
			type: "thread_settings_applied",
			thread_settings: { model: "gpt-6-luna", ...settings },
		});

	test("takes what Codex applied last", () => {
		expect(
			codexSettings([
				applied({
					reasoning_effort: "high",
					active_permission_profile: { id: ":workspace" },
					approvals_reviewer: "auto_review",
				}),
				tokens,
				applied({ reasoning_effort: "low" }),
			]),
		).toEqual({
			model: "gpt-6-luna",
			effort: "high",
			permission: "auto",
			at: Date.parse(T),
			contextUsed: 22_601,
			contextSize: 258_400,
		});
	});

	test("reads the turn's own row too", () => {
		expect(
			codexSettings([
				row("turn_context", {
					model: "gpt-6.3-astra",
					effort: "medium",
					active_permission_profile: { id: ":danger-full-access" },
				}),
			]),
		).toMatchObject({
			model: "gpt-6.3-astra",
			effort: "medium",
			permission: "full",
			contextUsed: null,
		});
	});

	test("knows full access a session started with, which names no profile", () => {
		const started = (approval_policy: string) =>
			codexSettings([
				row("turn_context", {
					model: "gpt-6.3-astra",
					approval_policy,
					permission_profile: { type: "disabled" },
				}),
			]).permission;
		expect(started("never")).toBe("full");
		expect(started("on-request")).toBeNull();
	});
});

test("linesFromEnd gives whole lines, however the reads cut them", () => {
	const path = join(mkdtempSync(join(tmpdir(), "lines-")), "session.jsonl");
	const lines = ["short", "é".repeat(40), "", "x".repeat(90), "last"];
	writeFileSync(path, `${lines.join("\n")}\n`);
	expect([...linesFromEnd(path, { firstBytes: 7 })]).toEqual(
		lines.filter(Boolean).reverse(),
	);
});
