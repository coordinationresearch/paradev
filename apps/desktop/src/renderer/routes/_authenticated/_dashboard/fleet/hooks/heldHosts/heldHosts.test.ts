import { afterEach, beforeEach, expect, jest, test } from "bun:test";
import { createHeldHosts } from "./heldHosts";

let asks: { hostUrl: string; startedAfter: number; answer: () => void }[] = [];
const read = (
	_hostId: string,
	hostUrl: string,
	{ startedAfter }: { startedAfter: number },
) =>
	new Promise<void>((answer) => {
		asks.push({ hostUrl, startedAfter, answer });
	});

const EVERY_MS = 2_000;
const pane = () => ({ since: Date.now(), everyMs: EVERY_MS });
const flush = async () => {
	for (let i = 0; i < 5; i++) await Promise.resolve();
};

beforeEach(() => {
	asks = [];
	jest.useFakeTimers();
});
afterEach(() => {
	jest.useRealTimers();
});

test("ten panes that open together make one request, then one per pause", async () => {
	const held = createHeldHosts(read);
	const panes = Array.from({ length: 10 }, pane);
	for (const each of panes) held.wait("mac", "url", each);
	expect(asks).toHaveLength(1);
	asks[0]?.answer();
	await flush();
	jest.advanceTimersByTime(EVERY_MS - 1);
	expect(asks).toHaveLength(1);
	jest.advanceTimersByTime(1);
	expect(asks).toHaveLength(2);
});

test("a stuck request stops holding up the next one after 5 s", () => {
	const held = createHeldHosts(read);
	held.wait("mac", "url", pane());
	jest.advanceTimersByTime(5_000 + EVERY_MS);
	expect(asks).toHaveLength(2);
	expect(asks[1]?.startedAfter).toBe(Date.now());
});

test("a stuck request's late answer doesn't add a second timer", async () => {
	const held = createHeldHosts(read);
	held.wait("mac", "url", pane());
	jest.advanceTimersByTime(5_000 + EVERY_MS);
	asks[0]?.answer();
	await flush();
	jest.advanceTimersByTime(EVERY_MS);
	expect(asks).toHaveLength(2);
});

test("a pane that opens later asks for itself, since older readings can't release it", () => {
	const held = createHeldHosts(read);
	held.wait("mac", "url", pane());
	jest.advanceTimersByTime(100);
	const later = pane();
	held.wait("mac", "url", later);
	expect(asks.map((a) => a.startedAfter)).toEqual([
		later.since - 100,
		later.since,
	]);
});

test("a new address is asked at once", () => {
	const held = createHeldHosts(read);
	const first = pane();
	const leave = held.wait("mac", "relay", first);
	held.wait("mac", "direct", first);
	leave();
	expect(asks.map((a) => a.hostUrl)).toEqual(["relay", "direct"]);
});

test("nothing asks once no pane waits", async () => {
	const held = createHeldHosts(read);
	const leave = [
		held.wait("mac", "url", pane()),
		held.wait("mac", "url", pane()),
	];
	for (const each of leave) each();
	asks[0]?.answer();
	await flush();
	jest.advanceTimersByTime(60_000);
	expect(asks).toHaveLength(1);
});
