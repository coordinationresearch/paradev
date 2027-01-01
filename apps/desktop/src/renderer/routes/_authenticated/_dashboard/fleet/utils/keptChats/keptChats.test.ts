import { expect, test } from "bun:test";
import type { TerminalChat } from "../terminalChat";
import { createKeptChats } from "./keptChats";

const chat = (file: string) => ({ file }) as TerminalChat;

test("the chat used longest ago goes first, and a touched one counts as used", async () => {
	const kept = createKeptChats(2);
	await kept.read("a", async () => chat("a"));
	await kept.read("b", async () => chat("b"));
	kept.touch(["a", "never-read"]);
	await kept.read("c", async () => chat("c"));
	expect(["a", "b", "c"].filter((id) => kept.get(id))).toEqual(["a", "c"]);
});

test.each([
	["a chat, then none", chat("found"), null],
	["none, then a chat", null, chat("old")],
])("the first of two overlapping answers counts: %s", async (_, first, second) => {
	const kept = createKeptChats(9);
	const slow = Promise.withResolvers<TerminalChat | null>();
	const late = kept.read("a", () => slow.promise);
	expect(await kept.read("a", async () => first)).toBe(true);
	slow.resolve(second);
	expect(await late).toBe(false);
	expect(kept.get("a")).toEqual(first);
});

test("a chat on screen is never dropped, and a cleared one is empty", async () => {
	const kept = createKeptChats(1);
	let calls = 0;
	const unwatch = kept.watch("a", () => calls++);
	await kept.read("a", async () => chat("a"));
	await kept.read("b", async () => chat("b"));
	expect(kept.get("a")).toEqual(chat("a"));
	await kept.read("a", async () => null);
	expect(kept.get("a")).toBeNull();
	expect(calls).toBe(2);
	unwatch();
	await kept.read("c", async () => chat("c"));
	expect(kept.get("a")).toBeUndefined();
});
