import { expect, test } from "bun:test";
import type { SessionSnapshot } from "@superset/chat/core";
import { type CodexStop, rememberStop, takeDropped } from "./codexStops";

const stop: CodexStop = {
	text: "Go on",
	from: 50_000,
	sentAt: 50_500,
	stopAt: 51_000,
	stoppedAt: 51_500,
};
type Turn = [id: string, status: string, startedAt: number, endedAt?: number];
const file = (turns: Turn[], messagesIn: string[] = []) =>
	({
		turns: new Map(
			turns.map(([id, status, startedAtMs, completedAtMs]) => [
				id,
				{ id, status, startedAtMs, completedAtMs },
			]),
		),
		items: new Map(
			messagesIn.map((turnId) => [
				turnId,
				{ turnId, item: { kind: "user_message" } },
			]),
		),
	}) as unknown as SessionSnapshot;
let terminals = 0;
const dropped = (...args: Parameters<typeof file>) => {
	const terminalId = `t${terminals++}`;
	rememberStop(terminalId, stop);
	return takeDropped(terminalId, file(...args)).length === 1;
};
const stopped: Turn = ["c", "interrupted", 50_600, 51_300];

test("gives back only the message whose stopped turn has none in the file", () => {
	expect(dropped([stopped])).toBe(true);
	expect(dropped([stopped], ["c"])).toBe(false);
	expect(dropped([["c", "running", 50_600]])).toBe(false);
	expect(dropped([["c", "completed", 50_600, 51_300]])).toBe(false);
});

test("a turn that another Esc stopped says nothing about this one", () => {
	const earlier: Turn = ["b", "interrupted", 49_200, 49_600];
	expect(dropped([earlier])).toBe(false);
	expect(dropped([earlier, stopped])).toBe(true);
	expect(dropped([["b", "completed", 49_200, 50_200], stopped])).toBe(true);
	expect(dropped([["d", "interrupted", 53_000, 54_500]])).toBe(false);
});

test("Codex can take seconds to stop, and the next turn isn't the stopped one", () => {
	expect(dropped([["c", "interrupted", 50_600, 53_500]])).toBe(true);
	const next: Turn = ["d", "interrupted", 52_200, 54_400];
	expect(dropped([stopped, next], ["c"])).toBe(false);
	expect(dropped([["c", "running", 50_600], next])).toBe(false);
});

test("a long turn whose message is on an older page isn't a dropped one", () => {
	expect(dropped([["a", "interrupted", 10_000, 51_300]])).toBe(false);
});

test("a message comes back once, and waits for a late page", () => {
	rememberStop("late", stop);
	expect(takeDropped("late", file([]))).toEqual([]);
	expect(takeDropped("late", file([stopped]))).toEqual([stop]);
	expect(takeDropped("late", file([stopped]))).toEqual([]);
});
