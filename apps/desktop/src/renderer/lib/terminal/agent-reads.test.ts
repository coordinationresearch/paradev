import { expect, test } from "bun:test";
import {
	earlierAgentRead,
	nextAgentRead,
	readForChat,
	readUpTo,
} from "./agent-reads";

const T = 1_000_000;
/** The agent's Mac runs an hour behind this one. */
const HOST = T - 3_600_000;
const event = (lastEventType: string, at: number, agentSessionId = "s") => ({
	agentSessionId,
	lastEventType,
	lastEventAt: HOST + at,
});
const started = nextAgentRead(null, event("Start", 0), T);

test("a Stop just after a hidden terminal's last output is the reply the user read", () => {
	const read = nextAgentRead(started, event("Stop", 60_000), T + 62_000);
	expect(readUpTo(read, T + 59_000)).toBe(HOST + 60_000);
	expect(readUpTo(read, T + 40_000)).toBeNull();
});

test("a short turn that began after the copy isn't", () => {
	const read = nextAgentRead(started, event("Stop", 10_000), T + 10_000);
	const again = nextAgentRead(read, event("Start", 12_000), T + 12_000);
	const over = nextAgentRead(again, event("Stop", 14_000), T + 14_000);
	expect(readUpTo(read, T + 11_000)).toBe(HOST + 10_000);
	expect(readUpTo(over, T + 11_000)).toBeNull();
});

test("a turn a stop hook sent back is read once its second end is on the copy", () => {
	const first = nextAgentRead(started, event("Stop", 10_000), T + 10_000);
	const second = nextAgentRead(first, event("Stop", 30_000), T + 30_500);
	expect(readUpTo(second, T + 29_000)).toBe(HOST + 30_000);
	expect(readUpTo(second, T + 9_000)).toBeNull();
	expect(readUpTo(second, T + 20_000)).toBeNull();
});

test("a reply whose end the Mac held back from a hidden pane isn't", () => {
	const read = nextAgentRead(started, event("Stop", 60_000), T + 60_500);
	expect(readUpTo(read, T + 55_000)).toBeNull();
});

test("a turn still going when the link died isn't", () => {
	expect(readUpTo(started, T + 60_000)).toBeNull();
	expect(readUpTo(undefined, T)).toBeNull();
});

test("a listing with nothing new keeps when it was first seen", () => {
	const read = nextAgentRead(started, event("Stop", 5_000), T + 5_000);
	expect(nextAgentRead(read, event("Stop", 5_000), T + 90_000)).toBe(read);
});

test("a restart keeps the copy's own record of the same event", () => {
	const stored = nextAgentRead(started, event("Stop", 5_000), T + 5_000);
	const ours = nextAgentRead(null, event("Stop", 5_000), T + 900_000);
	expect(earlierAgentRead(ours, stored)).toBe(stored);
	const newer = nextAgentRead(null, event("Stop", 70_000), T + 900_000);
	expect(earlierAgentRead(newer, stored)).toBe(newer);
});

test("a message from the chat waits only for the session the chat shows", () => {
	const over = nextAgentRead(started, event("Stop", 5_000), T + 5_000);
	const { sessionId } = over;
	if (!sessionId) throw new Error("no session");
	expect(readForChat(over, "another", null)).toBeUndefined();
	expect(readForChat(over, undefined, null)).toBeUndefined();
	expect(readForChat(null, sessionId, null)).toBeUndefined();
	expect(readForChat(over, sessionId, null)).toBe(HOST + 5_000);
	expect(readForChat(started, sessionId, null)).toBe("live");
	expect(readForChat(over, sessionId, T + 9_000)).toBe(HOST + 5_000);
	expect(readForChat(started, sessionId, T + 9_000)).toBeNull();
});
