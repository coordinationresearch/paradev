import { expect, test } from "bun:test";
import { createKeptChats } from "../keptChats";
import type { TerminalChat } from "../terminalChat";
import { type AheadSession, createChatsAhead } from "./createChatsAhead";

const chat = (file: string) => ({ file }) as TerminalChat;
const session = (
	terminalId: string,
	version = 1,
	hostUrl = "mac",
): AheadSession => ({ hostUrl, workspaceId: "w", terminalId, version });
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function setUp() {
	const kept = createKeptChats(200);
	const asked: string[] = [];
	const answers = new Map<string, PromiseWithResolvers<TerminalChat | null>>();
	const clock = { now: 0 };
	const wakes = new Set<{ at: number; run: () => void }>();
	const ahead = createChatsAhead({
		kept,
		now: () => clock.now,
		after: (ms, run) => {
			const wake = { at: clock.now + ms, run };
			wakes.add(wake);
			return () => wakes.delete(wake);
		},
		read: ({ terminalId }) => {
			asked.push(terminalId);
			const answer = Promise.withResolvers<TerminalChat | null>();
			answers.set(terminalId, answer);
			return answer.promise;
		},
	});
	const pass = async (ms: number) => {
		const end = clock.now + ms;
		for (;;) {
			const next = [...wakes].find(({ at }) => at <= end);
			if (!next) break;
			wakes.delete(next);
			clock.now = next.at;
			next.run();
			await settle();
		}
		clock.now = end;
	};
	const answer = async (terminalId: string) => {
		answers.get(terminalId)?.resolve(chat(terminalId));
		await settle();
	};
	const fail = async (terminalId: string) => {
		answers.get(terminalId)?.reject(new Error("no answer"));
		await settle();
	};
	return { kept, asked, ahead, pass, answer, fail };
}

test("one read finds out whether a Mac answers, then three at a time, the first ones first", async () => {
	const { asked, ahead, pass, answer } = setUp();
	ahead.want(["a", "b", "c", "d", "e"].map((id) => session(id)));
	await pass(999);
	expect(asked).toEqual([]);
	await pass(1);
	expect(asked).toEqual(["a"]);
	await answer("a");
	expect(asked).toEqual(["a", "b", "c", "d"]);
	await answer("c");
	expect(asked).toEqual(["a", "b", "c", "d", "e"]);
});

test("other sessions' changes don't put off a read", async () => {
	const { asked, ahead, pass } = setUp();
	for (const version of [1, 2, 3, 4]) {
		ahead.want([session("a"), session("busy", version)]);
		await pass(400);
	}
	expect(asked).toEqual(["a"]);
});

test("a failed read runs again a minute later by itself, and one that worked doesn't", async () => {
	const { asked, ahead, pass, answer, fail, kept } = setUp();
	ahead.want([session("a")]);
	await pass(1_000);
	await fail("a");
	await pass(59_999);
	expect(asked).toEqual(["a"]);
	await pass(1);
	expect(asked).toEqual(["a", "a"]);
	await answer("a");
	expect(kept.get("a")).toEqual(chat("a"));
	await pass(600_000);
	expect(asked).toEqual(["a", "a"]);
});

test("a Mac that is down holds one place, and the others read on", async () => {
	const { asked, ahead, pass, answer } = setUp();
	const down = ["x", "y", "z"].map((id) => session(id, 1, "down"));
	const up = ["a", "b", "c"].map((id) => session(id, 1, "up"));
	ahead.want([...down, ...up]);
	await pass(1_000);
	expect(asked).toEqual(["x", "a"]);
	await answer("a");
	expect(asked).toEqual(["x", "a", "b", "c"]);
});

test("Macs that failed never take the last place", async () => {
	const { asked, ahead, pass, answer, fail } = setUp();
	const macs = ["x", "y", "z"];
	const down = macs.flatMap((mac) => [
		session(`${mac}1`, 1, mac),
		session(`${mac}2`, 1, mac),
	]);
	ahead.want([...down, session("a", 1, "up"), session("b", 1, "up")]);
	await pass(1_000);
	expect(asked).toEqual(["x1", "y1", "z1"]);
	for (const mac of macs) await fail(`${mac}1`);
	expect(asked).toEqual(["x1", "y1", "z1", "a", "x2"]);
	await answer("a");
	expect(asked.slice(5)).toEqual(["y2", "b"]);
});

test("a session that keeps failing goes after its Mac's others", async () => {
	const { asked, ahead, pass, answer, fail } = setUp();
	ahead.want([session("bad"), session("b")]);
	await pass(1_000);
	await fail("bad");
	await pass(60_000);
	ahead.want([session("bad"), session("b"), session("c")]);
	await pass(1_000);
	await answer("b");
	expect(asked).toEqual(["bad", "b", "c", "bad"]);
});

test("a new address during a read brings one more read", async () => {
	const { asked, ahead, pass, answer } = setUp();
	ahead.want([session("a")]);
	await pass(1_000);
	ahead.want([session("a", 1, "moved")]);
	await pass(1_000);
	expect(asked).toEqual(["a"]);
	await answer("a");
	expect(asked).toEqual(["a", "a"]);
});

test("after a stop, the same list goes on where it was", async () => {
	const { asked, ahead, pass, answer } = setUp();
	const list = [session("a"), session("b")];
	ahead.want(list);
	await pass(1_000);
	ahead.stop();
	await answer("a");
	await pass(9_000);
	expect(asked).toEqual(["a"]);
	ahead.want(list);
	expect(asked).toEqual(["a", "b"]);
});
