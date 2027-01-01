import { expect, test } from "bun:test";
import type {
	WaitingMessage,
	WaitingMessagesNow,
} from "shared/types/waiting-messages";
import { createWaitingMessagesStore } from "./waitingMessages";

const target = {
	terminalId: "t",
	workspaceId: "w",
	hostId: "h",
	sessionId: "s",
};
const message = (change: Partial<WaitingMessage> = {}): WaitingMessage => ({
	...target,
	text: "one",
	status: "writing",
	read: null,
	rev: 1,
	changedAt: 1,
	...change,
});

/** Main answers each call only when the test says so. */
function setUp() {
	const answers: (() => void)[] = [];
	const calls: unknown[][] = [];
	const call =
		(name: string) =>
		(...args: unknown[]) => {
			calls.push([name, ...args]);
			return new Promise<void>((resolve) => answers.push(resolve));
		};
	let tell = (_: WaitingMessagesNow) => {};
	const store = createWaitingMessagesStore({
		onChange: (onData) => {
			tell = onData;
			return () => {};
		},
		write: call("write"),
		submit: call("submit"),
		queue: async () => "queued",
		takeTurn: async () => 1,
		endTurn: async () => {},
		discard: async (...args) => {
			await call("discard")(...args);
			return null;
		},
		markNoticed: async () => {},
		claim: async () => null,
		settle: async () => {},
	});
	store.getState().follow();
	return {
		state: store.getState,
		calls,
		tell: (...messages: WaitingMessage[]) =>
			tell({
				messages: Object.fromEntries(messages.map((m) => [m.terminalId, m])),
				isKept: true,
			}),
		answer: async () => {
			answers.shift()?.();
			await Bun.sleep(0);
		},
	};
}

test("what the user typed since stays while main still answers an older key", async () => {
	const { state, tell, answer } = setUp();
	state().write(target, "o");
	state().write(target, "on");
	tell(message({ text: "o" }), message({ terminalId: "u" }));
	expect(state().messages.t?.text).toBe("on");
	expect(state().messages.u?.text).toBe("one");
	await answer();
	expect(state().messages.t?.text).toBe("on");
	tell(message({ text: "on", rev: 2 }));
	await answer();
	expect(state().messages.t).toMatchObject({ text: "on", rev: 2 });
});

test("text and its Return reach main together", () => {
	const { state, calls } = setUp();
	state().submit(target, "why ", 5);
	expect(calls).toEqual([["submit", target, "why ", 5]]);
	expect(state().messages.t).toMatchObject({ status: "waiting", read: 5 });
});

test("one on its way takes no change", () => {
	const { state, calls, tell } = setUp();
	tell(message({ status: "sending" }));
	state().write(target, "two");
	state().submit(target, "two", 5);
	state().discard("t");
	expect(calls).toEqual([]);
	expect(state().messages.t?.text).toBe("one");
});

test("a discard shows at once, but one by its rev waits for main", async () => {
	const { state, tell, answer } = setUp();
	tell(message());
	state().discard("t", 0);
	expect(state().messages.t).toBeDefined();
	await answer();
	expect(state().messages.t).toBeDefined();
	state().discard("t");
	expect(state().messages.t).toBeUndefined();
	tell();
	await answer();
	expect(state().messages.t).toBeUndefined();
});
