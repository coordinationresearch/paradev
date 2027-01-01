import { expect, test } from "bun:test";
import type { TimelineEntry, TurnGroup } from "@superset/chat/core";
import type { Item } from "@superset/chat/protocol";
import { finalReplies } from "./finalReplies";

const entry = (id: string, kind: string): TimelineEntry => ({
	kind: "item",
	item: { id, kind, startedAtMs: 0 } as Item,
});
const run = (...ids: string[]): TimelineEntry => ({
	kind: "tool_run",
	items: ids.map((id) => ({ id, kind: "tool_call" }) as never),
});
const group = (
	status: "running" | "completed",
	...entries: TimelineEntry[]
): TurnGroup => ({
	turn: { id: "t", status, startedAtMs: 0 },
	turnId: "t",
	entries,
});
const drawn = (turn: TurnGroup) =>
	finalReplies([turn])[0]?.entries.map((shown) => {
		if (shown.kind === "item") return shown.item.id;
		if (shown.kind !== "tool_run") return shown.kind;
		return (shown.steps ?? shown.items).map((step) => step.id);
	});

test("a finished turn is the user's message, one line of work and the last reply", () => {
	const turn = group(
		"completed",
		entry("ask", "user_message"),
		entry("looking", "agent_message"),
		run("read", "grep"),
		entry("found it", "agent_message"),
		entry("edit", "tool_call"),
		entry("done", "agent_message"),
	);
	expect(drawn(turn)).toEqual([
		"ask",
		["looking", "read", "grep", "found it", "edit"],
		"done",
	]);
});

test("a message the user sent mid-turn stays in its place", () => {
	const turn = group(
		"completed",
		run("read"),
		entry("also this", "user_message"),
		run("edit"),
		entry("done", "agent_message"),
	);
	expect(drawn(turn)).toEqual([["read"], "also this", ["edit"], "done"]);
});

test("a running turn, and replies with no work between them, stay open", () => {
	const entries = [
		entry("one", "agent_message"),
		run("read"),
		entry("two", "agent_message"),
	];
	expect(drawn(group("running", ...entries))).toEqual(["one", ["read"], "two"]);
	const replies = [
		entry("one", "agent_message"),
		entry("two", "agent_message"),
	];
	expect(drawn(group("completed", ...replies))).toEqual(["one", "two"]);
});
