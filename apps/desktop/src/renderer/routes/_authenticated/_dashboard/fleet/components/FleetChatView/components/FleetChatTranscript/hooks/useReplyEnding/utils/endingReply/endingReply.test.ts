import { expect, test } from "bun:test";
import type { TurnGroup } from "@superset/chat/core";
import type { Item } from "@superset/chat/protocol";
import { endingReply } from "./endingReply";

const base = { turnId: "t", startedAtMs: 1, status: "completed" as const };
const you = (text: string) =>
	({
		...base,
		id: `you ${text}`,
		kind: "user_message",
		content: [{ type: "text", text }],
	}) as Item;
const reply = (text: string) =>
	({ ...base, id: text, kind: "agent_message", text }) as Item;
const failed = {
	...base,
	id: "failed",
	kind: "notice",
	noticeKind: "error",
} as Item;
const group = (
	status: "completed" | "running" | "interrupted",
	...items: Item[]
) =>
	({
		turnId: "t",
		turn: { id: "t", status },
		entries: items.map((item) => ({ kind: "item", item })),
	}) as unknown as TurnGroup;

const items = [you("Go"), reply("Looking."), reply("Review: the page.")];

test("a finished turn ends on its last reply", () => {
	expect(endingReply(group("completed", ...items))?.id).toBe(
		"Review: the page.",
	);
	expect(endingReply(group("completed", you("Yes")))).toBeNull();
	expect(endingReply(group("running", ...items))).toBeNull();
});

test("a turn that stopped or failed after its reply has no ending", () => {
	expect(endingReply(group("interrupted", ...items))).toBeNull();
	expect(endingReply(group("completed", ...items, failed))).toBeNull();
});
