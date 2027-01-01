import { describe, expect, test } from "bun:test";
import type { DurableEvent } from "@superset/chat/protocol";
import { MAX_PICTURE_LINE_BYTES } from "../stepPicture/stepPicture";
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

const notices = (events: DurableEvent[]) =>
	events.flatMap((event) =>
		event.type === "item" && event.item.kind === "notice"
			? [`${event.item.noticeKind}: ${event.item.text}`]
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

	test("leaves out the list of models the icon's menu opens, and works on", () => {
		const events = read(
			said("Fix the build"),
			said("<command-name>/model</command-name><command-args></command-args>"),
			said("<local-command-stdout>Set model</local-command-stdout>"),
		);
		expect(words(events)).toEqual(["Fix the build"]);
		expect(kindsOf(events)).not.toContain("turn completed");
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

	test("says who sent a message the user didn't write", () => {
		const relayed = (tag: string) =>
			`Another Claude session sent a message:\n<${tag}>\nShip it\n</${tag.split(" ")[0]}>`;
		const memo = { origin: { kind: "peer" } };
		const events = read(
			said(relayed('teammate-message teammate_id="builder"')),
			said(relayed('cross-session-message from="uds:1" from-name="Bubbles"'), {
				...memo,
				isMeta: true,
				promptSource: "system",
			}),
			line({
				type: "attachment",
				attachment: {
					type: "queued_command",
					commandMode: "prompt",
					prompt: '<agent-message from="a1">Done</agent-message>',
					...memo,
				},
			}),
			said(relayed("teammate-message"), { promptSource: "typed" }),
		);
		expect(notices(events)).toEqual([
			"info: Message from another session: builder",
			"info: Message from another session: Bubbles",
			"info: Message from another session",
		]);
		expect(words(events)).toEqual([relayed("teammate-message")]);
	});

	test("shows what Fleet typed as a notice, sent or queued", () => {
		const recovery =
			"Claude stopped because the login expired. Continue. (Sent by ~/Desktop/Agents/session-watch.)";
		const events = read(
			said(recovery, { promptSource: "typed" }),
			line({
				type: "attachment",
				attachment: {
					type: "queued_command",
					commandMode: "prompt",
					prompt: "Go on. (Sent by mac-recovery.)",
				},
			}),
			said("Who sent (Sent by mac-recovery.) here?"),
		);
		expect(notices(events)).toEqual([
			"info: Message from Fleet: Claude stopped because the login expired. Continue.",
			"info: Message from mac-recovery: Go on.",
		]);
		expect(words(events)).toEqual(["Who sent (Sent by mac-recovery.) here?"]);
		expect(kindsOf(events)[0]).toBe("turn running");
	});

	test("shows an API error as an error, and no reply where Claude gave none", () => {
		const events = read(
			said("Go"),
			line({
				type: "assistant",
				isApiErrorMessage: true,
				message: {
					model: "<synthetic>",
					content: [text("API Error: Connection dropped")],
				},
			}),
			line({
				type: "assistant",
				message: {
					model: "<synthetic>",
					content: [text("No response requested.")],
				},
			}),
			said("Again"),
		);
		expect(notices(events)).toEqual(["error: API Error: Connection dropped"]);
		expect(kindsOf(events)).toEqual([
			"turn running",
			"user_message",
			"notice",
			"turn completed",
			"turn running",
			"user_message",
		]);
	});

	test("a turn a message opened ends when it began, whichever page reads it", () => {
		const lines = [
			said("Go"),
			answered("m1", text("Done.")),
			turnEnds(),
			said("Another Claude session sent a message:\nHi", {
				isMeta: true,
				origin: { kind: "peer" },
			}),
			said("Next"),
		];
		const ends = (events: DurableEvent[]) =>
			events.flatMap((event) =>
				event.type === "turn" && event.turn.status === "interrupted"
					? [Math.floor(event.turn.completedAtMs ?? 0)]
					: [],
			);
		const sentAt = Date.parse(JSON.parse(lines[3] ?? "").timestamp);
		expect(ends(read(...lines))).toEqual([sentAt]);
		expect(ends(read(...lines.slice(3)))).toEqual([sentAt]);
	});

	test("another session's message leaves a running step its result", () => {
		const sent = said("Another Claude session sent a message:\nHi", {
			isMeta: true,
			origin: { kind: "peer" },
		});
		// A page beginning here would have the result without its call.
		expect(claudeFile.startsTurn(sent)).toBe(false);
		const events = read(
			said("Go"),
			answered("m1", bash("t1", "make")),
			sent,
			gave("t1", "ok"),
			turnEnds(),
		);
		expect(kindsOf(events)).toEqual([
			"turn running",
			"user_message",
			"tool_call running",
			"notice",
			"tool_call completed",
			"turn completed",
		]);
	});

	test("a line whose text isn't text is no words", () => {
		const words = { type: "text", text: { toString: null } };
		const fromPeer = said([words], {
			isMeta: true,
			origin: { kind: "peer" },
		});
		expect(claudeFile.startsTurn(fromPeer)).toBe(false);
		expect(() =>
			read(said("Go"), answered("m1", words), fromPeer, turnEnds()),
		).not.toThrow();
	});

	test("a record beside two results is neither's", () => {
		const events = read(
			said("Go"),
			answered("m1", bash("t1", "make"), bash("t2", "make test")),
			said(
				["t1", "t2"].map((id) => ({
					type: "tool_result",
					tool_use_id: id,
					content: "ok",
				})),
				{
					toolUseResult: {
						bashEditDiff: {
							files: [{ filePath: "/work/a", hunks: [{ lines: ["+x"] }] }],
						},
					},
				},
			),
		);
		expect(kindsOf(events).filter((kind) => /completed/.test(kind))).toEqual([
			"tool_call completed",
			"tool_call completed",
		]);
		expect(JSON.stringify(events)).not.toContain('"diff"');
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

	describe("a picture the agent looked at", () => {
		const picture = (data: string, media_type = "image/png") => ({
			type: "image",
			source: { type: "base64", media_type, data },
		});
		const PNG = Buffer.from(
			"89504e470d0a1a0a0000000d49484452000004b000000320",
			"hex",
		).toString("base64");
		const looked = (id: string, file_path: string) => ({
			type: "tool_use",
			id,
			name: "Read",
			input: { file_path },
		});
		const result = (id: string, ...content: object[]) => ({
			type: "tool_result",
			tool_use_id: id,
			content,
		});
		function stepsOf(at: number, ...lines: string[]) {
			const reader = claudeFile.reader({ cwd: "/work" });
			const items = lines
				.flatMap((raw) => reader.read(raw, at))
				.flatMap((event) => (event.type === "item" ? [event.item] : []));
			return items.filter(
				(item) => item.kind === "tool_call" && item.status === "completed",
			);
		}

		test("its step says where it is and how large, and not its bytes", () => {
			const shown = said([result("t1", picture(PNG))]);
			const steps = stepsOf(
				4096,
				said("Look"),
				answered("m1", looked("t1", "/work/shots/after.png")),
				shown,
			);
			expect(steps).toMatchObject([
				{
					id: "t1",
					attachments: [
						{
							type: "step_picture",
							at: 4096,
							index: 0,
							name: "after.png",
							mimeType: "image/png",
							width: 1200,
							height: 800,
						},
					],
				},
			]);
			expect(JSON.stringify(steps[0]?.attachments)).not.toContain(PNG);
			expect(claudeFile.picture(shown, 0)).toEqual({
				mimeType: "image/png",
				data: PNG,
			});
			expect(claudeFile.picture(shown, 1)).toBeNull();
		});

		test("two results in one line each keep their own", () => {
			const shown = said([
				result("t1", picture("b25l")),
				result("t2", picture("dHdv", "image/jpeg")),
			]);
			const steps = stepsOf(
				0,
				said("Look"),
				answered(
					"m1",
					looked("t1", "/work/one.png"),
					looked("t2", "/work/two.jpg"),
				),
				shown,
			);
			expect(
				steps.map(({ attachments }) =>
					(attachments as { name: string; index: number }[]).map(
						({ name, index }) => [name, claudeFile.picture(shown, index)?.data],
					),
				),
			).toEqual([[["one.png", "b25l"]], [["two.jpg", "dHdv"]]]);
		});

		test("a line too long to read again offers no picture", () => {
			const steps = stepsOf(
				0,
				said("Look"),
				answered("m1", looked("t1", "/work/one.png")),
				said([result("t1", picture("A".repeat(MAX_PICTURE_LINE_BYTES)))]),
			);
			expect(steps).toHaveLength(1);
			expect(steps[0]?.attachments).toBeUndefined();
		});
	});
});
