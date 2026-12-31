import { expect, test } from "bun:test";
import { createKeptChats } from "../keptChats";
import type { TerminalChat } from "../terminalChat";
import { createPaneReads } from "./createPaneReads";

const place = { hostUrl: "http://mac", workspaceId: "w", terminalId: "a" };
const found = { file: "found", hasOlder: false } as TerminalChat;

test("a pane whose answer came second reads again from what is kept", async () => {
	const kept = createKeptChats(9);
	const asked: (string | undefined)[] = [];
	const first = Promise.withResolvers<TerminalChat | null>();
	const reads = createPaneReads({
		kept,
		read: async (_, before) => {
			asked.push(before?.file);
			return asked.length === 1 ? first.promise : before;
		},
	});
	const polled = reads(place)("newer");
	await kept.read("a", async () => found);
	first.resolve(null);
	expect(await polled).toBe(true);
	expect(asked).toEqual([undefined, "found"]);
	expect(kept.get("a")).toBe(found);
	expect(await reads(place)("older")).toBe(false);
});

test("two panes on one terminal share one line of reads", () => {
	const reads = createPaneReads({
		kept: createKeptChats(9),
		read: async () => null,
	});
	expect(reads({ ...place })).toBe(reads(place));
	expect(reads({ ...place, terminalId: "b" })).not.toBe(reads(place));
});
