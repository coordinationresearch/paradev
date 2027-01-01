import { describe, expect, test } from "bun:test";
import type { DurableEvent } from "@superset/chat/protocol";
import {
	newestSaid,
	type SessionChat,
	sentMessage,
	settled,
	stillWaiting,
	withLaunch,
	withoutId,
	withoutOne,
	withoutSent,
	withPage,
	writtenAs,
} from "./terminalChat";

const turn = (id: string, status: "running" | "completed", at: number) =>
	({ type: "turn", turn: { id, status, startedAtMs: at } }) as DurableEvent;
const said = (id: string, text: string, turnId: string, at: number) =>
	({
		type: "item",
		turnId,
		item: {
			id,
			kind: "user_message",
			startedAtMs: at,
			content: [{ type: "text", text }],
		},
	}) as DurableEvent;
type Page = NonNullable<SessionChat["page"]>;
const answer = (page: Partial<Page> | null, file = "a"): SessionChat => ({
	file,
	harness: "claude-code",
	page: page && {
		events: [],
		start: 50,
		turn: 50,
		end: 100,
		hasOlder: true,
		isFresh: false,
		loose: [],
		...page,
	},
});
const latest = answer({
	isFresh: true,
	events: [turn("b", "running", 10), said("m", "Go on", "b", 10)],
});
const opened = () => {
	const chat = withPage(null, latest);
	if (!chat) throw new Error("no chat");
	return chat;
};

describe("withPage", () => {
	test("adds what came after and what came before, each at its end", () => {
		const newer = withPage(
			opened(),
			answer({ events: [turn("b", "completed", 10)], end: 120 }),
		);
		expect(newer?.snapshot.turns.get("b")?.status).toBe("completed");
		expect(newer).toMatchObject({ start: 50, end: 120 });
		const older = withPage(
			newer,
			answer({
				events: [turn("a", "completed", 1)],
				start: 0,
				end: 50,
				hasOlder: false,
			}),
		);
		expect([...(older?.snapshot.turns.keys() ?? [])].sort()).toEqual([
			"a",
			"b",
		]);
		expect(older).toMatchObject({ start: 0, end: 120, hasOlder: false });
	});

	test("keeps the chat when nothing was written, and starts over on another file", () => {
		const chat = opened();
		expect(withPage(chat, answer(null))).toBe(chat);
		const cleared = withPage(
			chat,
			answer({ isFresh: true, events: [turn("z", "running", 90)] }, "b"),
		);
		expect([...(cleared?.snapshot.turns.keys() ?? [])]).toEqual(["z"]);
	});
});

describe("settled", () => {
	const status = (agent: Parameters<typeof settled>[1]) =>
		settled(opened().snapshot, agent).turns.get("b")?.status;

	test("ends a turn whose agent stopped after its last line", () => {
		expect(status({ status: "waiting", at: 20 })).toBe("completed");
		expect(status({ status: "waiting", at: 20, isStopped: true })).toBe(
			"interrupted",
		);
		expect(status({ status: "working", at: 20 })).toBe("running");
	});

	test("leaves one that went on after a Stop open", () => {
		expect(status({ status: "waiting", at: 5 })).toBe("running");
	});
});

test("a sent message waits until the file has it, or its command writes nothing", () => {
	const { snapshot } = opened();
	const sent = { id: "s", text: "Go  on", sentAt: 0, after: 9, before: 0 };
	const left = (message: typeof sent, isWorking: boolean, now: number) =>
		stillWaiting([message], snapshot, { isWorking, now }).length;
	expect(left(sent, true, 1)).toBe(0);
	expect(left({ ...sent, before: 1 }, true, 99_999)).toBe(1);
	expect(left({ ...sent, text: "/config" }, false, 1)).toBe(1);
	expect(left({ ...sent, text: "/config" }, false, 99_999)).toBe(0);
});

test("an older page with the same words doesn't stand for a sent message", () => {
	const chat = opened();
	const agent = { isWorking: true, now: 1 };
	const sent = sentMessage([], "Go on", chat.snapshot, agent);
	const older = withPage(
		chat,
		answer({ events: [said("l", "Go on", "a", 1)], start: 0, end: 50 }),
	);
	const left = (snapshot = older?.snapshot) =>
		stillWaiting([sent], snapshot, agent).length;
	expect(left()).toBe(1);
	const newer = withPage(
		older,
		answer({ events: [said("n", "Go on", "c", 11)], end: 130 }),
	);
	expect(left(newer?.snapshot)).toBe(0);
});

test("the second of two messages with the same words waits for its own", () => {
	const chat = opened();
	const agent = { isWorking: true, now: 1 };
	const first = sentMessage([], "Yes  please", chat.snapshot, agent);
	const second = sentMessage([first], "Yes please", chat.snapshot, agent);
	const newer = withPage(
		chat,
		answer({ events: [said("y", "Yes please", "c", 11)], end: 130 }),
	);
	expect(stillWaiting([first, second], newer?.snapshot, agent)).toEqual([
		second,
	]);
});

test("the second of two same messages waits for one less when the first goes back", () => {
	const { snapshot } = opened();
	const agent = { isWorking: true, now: 1 };
	const first = sentMessage([], "Stop", snapshot, agent);
	const second = sentMessage([first], "Stop", snapshot, { ...agent, now: 2 });
	expect(second.before).toBe(1);
	expect(withoutSent([first, second], 1)).toEqual([{ ...second, before: 0 }]);
});

test("the newest message is one the file still waits for, unless it got another", () => {
	const chat = opened();
	const agent = { isWorking: true, now: 1 };
	const none = new Set<string>();
	expect(newestSaid(chat.snapshot, [], none)).toBe("Go on");
	const older = withPage(
		chat,
		answer({ events: [said("l", "Begin", "a", 1)], start: 0, end: 50 }),
	);
	expect(newestSaid(older?.snapshot, [], none)).toBe("Go on");
	const sent = sentMessage([], "Then stop", chat.snapshot, agent);
	expect(newestSaid(chat.snapshot, [sent], none)).toBe("Then stop");
	const after = (text: string) =>
		withPage(chat, answer({ events: [said("n", text, "c", 11)], end: 130 }))
			?.snapshot;
	expect(newestSaid(after("Then stop"), [sent], none)).toBe("Then stop");
	expect(newestSaid(after("Something else"), [sent], none)).toBeUndefined();
	const had = new Set([sent.id]);
	expect(newestSaid(after("Something else"), [sent], had)).toBe(
		"Something else",
	);
});

test("a message that went back in the user's box leaves the others waiting", () => {
	const agent = { isWorking: true, now: 1 };
	const first = sentMessage([], "Go on", undefined, agent);
	const same = sentMessage([first], "Go on", undefined, agent);
	const last = sentMessage([first, same], "Then stop", undefined, agent);
	expect(withoutOne([first, same, last], "Go on")).toEqual([first, last]);
	expect(withoutOne([last], "Go on")).toEqual([last]);
});

test("a message the terminal refused no longer holds up the next one with its words", () => {
	const agent = { isWorking: true, now: 1 };
	const refused = { ...sentMessage([], "Go on", undefined, agent), id: "a" };
	const next = {
		...sentMessage([refused], "Go on", undefined, agent),
		id: "b",
	};
	expect(withoutId([refused, next], "a")).toEqual([{ ...next, before: 0 }]);
});

test("after /clear, a message the old file had doesn't wait again", () => {
	const agent = { isWorking: true, now: 1 };
	const old = sentMessage([], "Go on", undefined, agent);
	const had = new Set([old.id]);
	const next = sentMessage([old], "Go on", undefined, {
		...agent,
		now: 2,
		had,
	});
	expect(next.before).toBe(0);
	expect(stillWaiting([old, next], undefined, { ...agent, had })).toEqual([
		next,
	]);
});

describe("the message an agent was started with", () => {
	const [launch] = withLaunch([], "Fix the build", 1_000);
	if (!launch) throw new Error("no message");
	const idle = { isWorking: false, now: 60_000 };

	test("waits through a slow start, and not for ever", () => {
		expect(stillWaiting([launch], undefined, idle)).toEqual([launch]);
		expect(
			stillWaiting([launch], undefined, { ...idle, now: 200_000 }),
		).toEqual([]);
	});

	test("is the first message in the file, however the agent wrote it", () => {
		const chat = withPage(
			null,
			answer({
				isFresh: true,
				events: [
					turn("b", "running", 10),
					said("first", "Fix the build, with a file", "b", 10),
					said("second", "Go on", "b", 20),
				],
			}),
		);
		expect(writtenAs(chat?.snapshot, launch)?.id).toBe("first");
		expect(stillWaiting([launch], chat?.snapshot, idle)).toEqual([]);
	});

	test("leaves the same words the user sent meanwhile waiting for a message of their own", () => {
		const again = sentMessage([], "Fix the build", undefined, idle);
		const chat = withPage(
			null,
			answer({
				isFresh: true,
				events: [
					turn("b", "running", 10),
					said("first", "Fix the build", "b", 10),
				],
			}),
		);
		expect(
			stillWaiting(
				withLaunch([again], "Fix the build", 1_000),
				chat?.snapshot,
				idle,
			).map(({ id }) => id),
		).toEqual([again.id]);
	});

	test("the same words sent after it are found when the agent wrote the first its own way", () => {
		const again = sentMessage([launch], "Fix the build", undefined, idle);
		const chat = withPage(
			null,
			answer({
				isFresh: true,
				events: [
					turn("b", "running", 10),
					said("first", "Fix the build, with a file", "b", 10),
					said("second", "Fix the build", "b", 20),
				],
			}),
		);
		expect(writtenAs(chat?.snapshot, again)?.id).toBe("second");
	});

	test("comes before what the user sent meanwhile, once", () => {
		const later = sentMessage([], "Go on", undefined, idle);
		const both = withLaunch([later], "Fix the build", 1_000);
		expect(both.map(({ text }) => text)).toEqual(["Fix the build", "Go on"]);
		expect(withLaunch(both, "Fix the build", 2_000)).toEqual(both);
	});
});
