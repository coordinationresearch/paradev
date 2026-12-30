import { expect, test } from "bun:test";
import type { SavedTerminalCopy } from "shared/types/saved-copies";
import { fitsInCopy, SavedCopies } from "./saved-copies";

const contents = (buffer: string) => ({
	buffer,
	currentAt: 1,
	cols: 80,
	rows: 24,
	anchor: null,
	proven: true,
});
const settled = () => new Promise((done) => setTimeout(done, 0));

function setUp({ keeps = true } = {}) {
	const files = new Map<string, SavedTerminalCopy>();
	const main = { keeps, writes: 0, removed: [] as string[] };
	const copies = new SavedCopies({
		read: async (id) => files.get(id) ?? null,
		write: async (copy) => {
			main.writes++;
			if (main.keeps) files.set(copy.terminalId, copy);
			return main.keeps;
		},
		writeNow: (copy) => {
			files.set(copy.terminalId, copy);
			return true;
		},
		removeTerminal: async (id) => {
			main.removed.push(id);
			files.delete(id);
		},
	});
	return { copies, files, main };
}

test("a copy is there at once after a save, and from its file later", async () => {
	const { copies, files } = setUp();
	copies.setOwner("a", "host", "ws");
	copies.save("a", contents("one"));
	expect(copies.peek("a")?.buffer).toBe("one");
	await settled();
	expect(files.get("a")).toMatchObject({ hostId: "host", workspaceId: "ws" });
	expect(copies.peek("a")).toBeNull();
	expect(copies.savedInThisRun("a")).toBe(true);
	await copies.load("a");
	expect(copies.peek("a")?.buffer).toBe("one");
	copies.release("a");
	expect(copies.peek("a")).toBeNull();
});

test("a copy loaded before its write settles stays for the pane to mount on", async () => {
	const { copies } = setUp();
	copies.save("a", contents("one"));
	void copies.load("a");
	await settled();
	expect(copies.peek("a")?.buffer).toBe("one");
});

test("a save during a read wins", async () => {
	const { copies, files } = setUp({ keeps: false });
	files.set("a", {
		terminalId: "a",
		hostId: "",
		workspaceId: "",
		...contents("old"),
	});
	const loading = copies.load("a");
	copies.save("a", contents("new"));
	expect((await loading)?.buffer).toBe("new");
});

test("a read that finishes after a removal or a sign-out brings nothing back", async () => {
	const { copies, files } = setUp();
	copies.save("a", contents("one"));
	await settled();
	const late = copies.load("a");
	copies.remove("a");
	files.clear();
	expect(await late).toBeNull();
	expect(copies.peek("a")).toBeNull();
});

test("a first read in flight brings nothing back after a sign-out or a switch-off", async () => {
	for (const wipe of [
		(copies: SavedCopies) => copies.setSignedIn(false),
		(copies: SavedCopies) => copies.setOn(false),
	]) {
		const reads: ((copy: SavedTerminalCopy | null) => void)[] = [];
		const copies = new SavedCopies({
			read: () => new Promise((answer) => reads.push(answer)),
			write: async () => true,
			writeNow: () => true,
			removeTerminal: async () => {},
		});
		const loading = copies.load("a");
		wipe(copies);
		reads[0]?.({
			terminalId: "a",
			hostId: "",
			workspaceId: "",
			...contents("old"),
		});
		await settled();
		reads[1]?.(null);
		expect(await loading).toBeNull();
		expect(copies.peek("a")).toBeNull();
	}
});

test("a sign-out drops what waits here, and closing panes save nothing", async () => {
	const { copies, main } = setUp();
	copies.setOn(false);
	copies.save("a", contents("one"));
	copies.setSignedIn(false);
	copies.save("b", contents("two"));
	copies.setSignedIn(true);
	copies.setOn(true);
	await settled();
	expect(main.writes).toBe(0);
	expect(copies.peek("a")).toBeNull();
});

test("a closing window's copies are written before it goes", () => {
	const { copies, files } = setUp({ keeps: false });
	copies.save("a", contents("one"));
	copies.writePendingNow();
	expect(files.get("a")?.buffer).toBe("one");
});

test("a copy main didn't keep stays here and goes out with the next save", async () => {
	const { copies, files, main } = setUp({ keeps: false });
	copies.save("a", contents("one"));
	await settled();
	expect(copies.peek("a")?.buffer).toBe("one");
	main.keeps = true;
	copies.save("b", contents("two"));
	await settled();
	expect([...files.keys()].sort()).toEqual(["a", "b"]);
});

test("switched off, copies stay in memory only, up to a limit", async () => {
	const { copies, files, main } = setUp();
	copies.setOn(false);
	const room = ["a", "b", "c"].map((id) =>
		copies.save(id, contents(id.repeat(4_000_000))),
	);
	expect(room).toEqual([true, true, false]);
	await settled();
	expect(main.writes).toBe(0);
	expect(["a", "b", "c"].filter((id) => copies.peek(id))).toEqual(["a", "b"]);
	copies.setOn(true);
	await settled();
	expect([...files.keys()]).toEqual(["a", "b"]);
});

test("a removed terminal's copy is gone here and in main", async () => {
	const { copies, files, main } = setUp();
	copies.save("a", contents("one"));
	copies.remove("a");
	await settled();
	expect(copies.peek("a")).toBeNull();
	expect(copies.savedInThisRun("a")).toBe(false);
	expect(main.removed).toEqual(["a"]);
	expect(files.size).toBe(0);
});

test("the size limit counts bytes", () => {
	expect(fitsInCopy("a".repeat(2_000_000))).toBe(true);
	expect(fitsInCopy("a".repeat(2_000_001))).toBe(false);
	expect(fitsInCopy("✳".repeat(700_000))).toBe(false);
});

test("a copy keeps which agent it shows for the next run", async () => {
	const { copies, files } = setUp();
	expect(copies.agentOf("a")).toBeUndefined();
	const stop = {
		terminalId: "a",
		agentSessionId: "s1",
		lastEventType: "Stop",
		lastEventAt: 5,
	};
	copies.setOwner("a", "h", "w");
	copies.setOwner("b", "h", "w");
	copies.setOwner("c", "h", "elsewhere");
	copies.setAgents("w", [stop], 1_000);
	const read = {
		sessionId: "s1",
		lastEventAt: 5,
		isOver: true,
		openedAt: 1_000,
		seenAt: 1_000,
	};
	copies.save("a", contents("one"));
	copies.save("b", contents("$"));
	expect(copies.agentOf("c")).toBeUndefined();
	await settled();

	const next = setUp();
	for (const [id, copy] of files) next.files.set(id, copy);
	await Promise.all([next.copies.load("a"), next.copies.load("b")]);
	expect(next.copies.agentOf("a")).toEqual(read);
	expect(next.copies.agentOf("b")).toBeNull();

	// A restart lists the same event later; the file says when it was seen.
	const relisted = setUp();
	for (const [id, copy] of files) relisted.files.set(id, copy);
	relisted.copies.setAgents("w", [stop], 90_000);
	await relisted.copies.load("a");
	expect(relisted.copies.agentOf("a")).toEqual(read);

	// What its Mac says now wins over an older file.
	copies.setAgents("w", [], 2_000);
	await copies.load("a");
	expect(copies.agentOf("a")).toBeNull();
	copies.remove("a");
	expect(copies.agentOf("a")).toBeUndefined();
});
