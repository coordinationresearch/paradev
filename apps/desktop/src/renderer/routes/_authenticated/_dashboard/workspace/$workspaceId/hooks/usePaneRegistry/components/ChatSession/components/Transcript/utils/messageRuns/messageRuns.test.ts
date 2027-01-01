import { describe, expect, test } from "bun:test";
import { CONTINUE_PROMPT, continuePrompt } from "@superset/chat/core";
import type { Item, UserContent, UserMessage } from "@superset/chat/protocol";
import { attachmentTag } from "../../components/UserMessageRow/fixtures";
import type { TranscriptRow } from "../transcriptRows";
import { messageRuns } from "./messageRuns";

const MINUTE = 60_000;
const NOW = 60 * MINUTE;

function item(value: Item): TranscriptRow {
	return { kind: "item", key: value.id, groupStart: false, item: value };
}

function mine(
	id: string,
	minute: number,
	text = "And the button",
	part: Partial<Extract<UserContent, { type: "text" }>> = {},
	fields: Partial<UserMessage> = {},
): TranscriptRow {
	return item({
		id,
		kind: "user_message",
		startedAtMs: minute * MINUTE,
		content: [{ type: "text", text, ...part }],
		...fields,
	} as UserMessage);
}

function theirs(id: string, minute: number): TranscriptRow {
	return item({
		id,
		kind: "agent_message",
		text: "Done.",
		startedAtMs: minute * MINUTE,
	} as Item);
}

function sending(
	key: string,
	content: UserContent[] = [{ type: "text", text: "One more" }],
): TranscriptRow {
	return {
		kind: "outbox",
		key,
		groupStart: true,
		entry: {
			commandId: key,
			clientId: key,
			content,
			state: "queued",
			attempts: 0,
			lastError: null,
		},
	};
}

const joined = (...rows: TranscriptRow[]) => [
	...messageRuns(rows, "claude", { shownAtMs: () => NOW }),
];

describe("messageRuns", () => {
	test("joins the user's messages less than ten minutes apart, each to the one before", () => {
		expect(joined(mine("a", 1), mine("b", 10), mine("c", 19))).toEqual([
			"b",
			"c",
		]);
		expect(joined(mine("a", 1), mine("b", 11))).toEqual([]);
	});

	test("starts again after a reply", () => {
		expect(
			joined(mine("a", 1), theirs("r", 2), mine("b", 3), mine("c", 4)),
		).toEqual(["c"]);
	});

	test("joins a message on its way by the time now", () => {
		expect(joined(mine("a", 55), sending("s1"), sending("s2"))).toEqual([
			"s1",
			"s2",
		]);
		expect(joined(mine("a", 40), sending("s1"))).toEqual([]);
	});

	test("goes by when each message on its way first showed", () => {
		const shown: Record<string, number> = { s1: 40, s2: 55, s3: 56 };
		expect([
			...messageRuns(
				[mine("a", 31), sending("s1"), sending("s2"), sending("s3")],
				"claude",
				{ shownAtMs: (id) => (shown[id] ?? 0) * MINUTE },
			),
		]).toEqual(["s1", "s3"]);
	});

	test("leaves a message still sending its own status, over one held back", () => {
		const waiting = { shownAtMs: () => NOW, heldBackId: "s2" };
		expect([
			...messageRuns([sending("s1"), sending("s2")], "claude", waiting),
		]).toEqual([]);
		expect([
			...messageRuns([mine("a", 59), sending("s2")], "claude", waiting),
		]).toEqual(["s2"]);
	});

	test("keeps apart what draws no bubble, and what someone else sent or a heading names", () => {
		expect(
			joined(mine("a", 1), mine("b", 2, CONTINUE_PROMPT), mine("c", 3)),
		).toEqual([]);
		expect(joined(mine("a", 59), sending("s1", continuePrompt()))).toEqual([]);
		expect(
			joined(mine("a", 1), mine("b", 2, attachmentTag("a.png", "image/png"))),
		).toEqual([]);
		expect(
			joined(mine("a", 1), mine("b", 2, "Go", {}, { from: "parent" })),
		).toEqual([]);
		expect(
			joined(mine("a", 1), mine("b", 2, "Yes", { isOnePress: true })),
		).toEqual([]);
		expect(
			joined(
				mine("a", 1),
				mine("b", 2, "Review", { startedBy: "Fleet's jobs" }),
			),
		).toEqual([]);
		expect(
			joined(
				mine("a", 1, "Review", { startedBy: "Fleet's jobs" }),
				mine("b", 2),
			),
		).toEqual([]);
	});
});
