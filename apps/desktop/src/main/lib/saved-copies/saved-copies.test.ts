import { afterEach, beforeEach, expect, test } from "bun:test";
import {
	chmodSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	statSync,
	truncateSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SavedTerminalCopy } from "shared/types/saved-copies";
import { SavedCopies } from "./saved-copies";
import { SavedCopiesStore } from "./saved-copies-store";

const NOW = 1_700_000_000_000;
const DAY = 24 * 60 * 60 * 1000;
let root: string;
let dir: string;
let now: number;

beforeEach(() => {
	root = mkdtempSync(join(tmpdir(), "saved-copies-"));
	dir = join(root, "terminal-copies");
	now = NOW;
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const open = (limits: { maxTotalBytes?: number; maxCopyBytes?: number } = {}) =>
	new SavedCopiesStore({ dir, now: () => now, ...limits });

const copy = (
	terminalId: string,
	over: Partial<SavedTerminalCopy> = {},
): SavedTerminalCopy => ({
	terminalId,
	hostId: "host",
	workspaceId: "ws",
	currentAt: NOW,
	cols: 80,
	rows: 24,
	anchor: { epoch: "e1", seq: 7 },
	proven: true,
	buffer: `text of ${terminalId} ✳`,
	...over,
});

const service = async (config = join(root, "none.json"), isSignedIn = true) => {
	const copies = new SavedCopies(open(), config, Promise.resolve(isSignedIn));
	await copies.whenKnown();
	return copies;
};

const names = () => readdirSync(dir);
const mode = (path: string) => statSync(path).mode & 0o777;

test("a copy comes back whole after a restart, readable by this user only", () => {
	const umask = process.umask(0);
	try {
		expect(open().write(copy("a/../b"))).toBe(true);
	} finally {
		process.umask(umask);
	}
	expect(open().read("a/../b")).toEqual(copy("a/../b"));
	expect(names()).toHaveLength(1);
	expect(names()[0]).toMatch(/^[0-9a-f]{64}\.copy$/);
	expect(mode(dir)).toBe(0o700);
	expect(mode(join(dir, names()[0] as string))).toBe(0o600);

	chmodSync(dir, 0o755);
	open().read("a/../b");
	expect(mode(dir)).toBe(0o700);
});

test("the oldest copies go when the total passes the limit", () => {
	const store = open({ maxTotalBytes: 2_500 });
	const buffer = "x".repeat(800);
	store.write(copy("old", { buffer, currentAt: NOW - 3 }));
	store.write(copy("mid", { buffer, currentAt: NOW - 2 }));
	store.write(copy("new", { buffer, currentAt: NOW - 1 }));
	expect(store.read("old")).toBeNull();
	expect(store.read("mid")?.buffer).toBe(buffer);
	expect(store.read("new")?.buffer).toBe(buffer);
	expect(names()).toHaveLength(2);
});

test("a copy over its own limit is refused", () => {
	const store = open({ maxCopyBytes: 10 });
	expect(store.write(copy("a", { buffer: "✳✳✳✳" }))).toBe(false);
	expect(store.write(copy("a", { buffer: "✳✳✳" }))).toBe(true);
});

test("a copy past its age limit is not shown and goes from the disk", () => {
	const store = open();
	store.write(copy("a"));
	store.write(copy("b"));
	now += 15 * DAY;
	expect(store.read("a")).toBeNull();
	store.prune();
	expect(names()).toEqual([]);
});

test("a damaged, half written or unknown file reads as no copy and is removed", () => {
	const store = open();
	store.write(copy("cut"));
	const file = join(dir, names()[0] as string);
	truncateSync(file, statSync(file).size - 3);
	writeFileSync(join(dir, "crash.draft"), "half");
	writeFileSync(join(dir, "stranger.copy"), '{"v":2}\n');
	mkdirSync(join(dir, "folder"));
	const again = open();
	expect(again.read("cut")).toBeNull();
	expect(names()).toEqual([]);
});

test("the later of two windows' saves is kept", () => {
	const store = open();
	store.write(copy("a", { buffer: "later" }));
	expect(store.write(copy("a", { buffer: "earlier", currentAt: 1 }))).toBe(
		true,
	);
	expect(store.read("a")?.buffer).toBe("later");
});

test("a removed terminal or workspace is not saved again by a pane still open", () => {
	const store = open();
	store.write(copy("ended"));
	store.write(copy("archived", { workspaceId: "gone" }));
	store.removeTerminal("ended");
	store.removeWorkspace("host", "gone");
	store.write(copy("ended"));
	store.write(copy("archived", { workspaceId: "gone" }));
	expect(names()).toEqual([]);

	store.keepOnly("host", new Set(["gone"]));
	store.write(copy("archived", { workspaceId: "gone" }));
	expect(store.read("archived")).not.toBeNull();
});

test("a host's list removes only that host's missing workspaces", () => {
	const store = open();
	store.write(copy("kept"));
	store.write(copy("missing", { workspaceId: "gone" }));
	store.write(copy("elsewhere", { hostId: "other", workspaceId: "gone" }));
	store.write(copy("unowned", { hostId: "", workspaceId: "" }));
	store.keepOnly("host", new Set(["ws"]));
	expect(
		["kept", "missing", "elsewhere", "unowned"].filter((id) => store.read(id)),
	).toEqual(["kept", "elsewhere", "unowned"]);
});

test("a workspace gone from its host's list is not saved again", () => {
	const store = open();
	store.keepOnly("host", new Set(["ws", "gone"]));
	store.keepOnly("host", new Set(["ws"]));
	store.write(copy("late", { workspaceId: "gone" }));
	expect(store.read("late")).toBeNull();
});

test("a file that can't be removed is never read, and goes when it can be", () => {
	const store = open();
	store.write(copy("a"));
	chmodSync(dir, 0o500);
	store.removeTerminal("a");
	expect(store.read("a")).toBeNull();
	expect(names()).toHaveLength(1);
	chmodSync(dir, 0o700);
	store.prune();
	expect(names()).toEqual([]);
});

test("a purge that failed is finished by the next start, and nothing is read before that", () => {
	const stuck = () =>
		new SavedCopiesStore({
			dir,
			now: () => now,
			remove: () => {
				throw new Error("busy");
			},
		});
	const store = stuck();
	store.write(copy("a"));
	store.clear();
	expect(store.read("a")).toBeNull();
	expect(stuck().read("a")).toBeNull();
	expect(names()).toHaveLength(1);

	const next = open();
	expect(next.read("a")).toBeNull();
	expect(readdirSync(root)).toEqual([]);
	expect(next.write(copy("a"))).toBe(true);
	expect(open().read("a")).not.toBeNull();
});

test("what one host drops or archives leaves another host's copies alone", () => {
	const store = open();
	store.write(copy("a", { hostId: "A" }));
	store.write(copy("b", { hostId: "B" }));
	store.keepOnly("A", new Set());
	store.removeWorkspace("A", "ws");
	expect(store.read("a")).toBeNull();
	store.write(copy("b", { hostId: "B", buffer: "newer" }));
	expect(store.read("b")?.buffer).toBe("newer");
	store.keepOnly("B", new Set(["ws"]));
	store.write(copy("a", { hostId: "A" }));
	expect(store.read("a")).toBeNull();
});

test("a copy that can't be written is refused and leaves no draft", () => {
	writeFileSync(dir, "a file where the folder goes");
	expect(open().write(copy("a"))).toBe(false);
	expect(readFileSync(dir, "utf8")).toBe("a file where the folder goes");
});

test("the switch deletes every copy, and an unreadable one deletes none", async () => {
	const config = join(root, "saved-copies.json");
	const copies = await service(config);
	const seen: boolean[] = [];
	copies.on("on", (on) => seen.push(on));
	copies.reload();
	copies.write(copy("a"));
	writeFileSync(config, '{"enab');
	copies.reload();
	expect(copies.read("a")).not.toBeNull();

	const booted = await service(config);
	booted.reload();
	expect(booted.isOn()).toBe(false);
	expect(booted.read("a")).toBeNull();
	expect(names()).toHaveLength(1);

	writeFileSync(config, '{"enabled": false}');
	copies.reload();
	expect(copies.write(copy("a"))).toBe(false);
	expect(readdirSync(root)).toEqual(["saved-copies.json"]);

	writeFileSync(config, '{"enabled": true}');
	copies.reload();
	expect(copies.read("a")).toBeNull();
	expect(copies.write(copy("a"))).toBe(true);
	expect(seen).toEqual([true, false, true]);
});

test("a sign-out deletes every copy and panes that close after it save none", async () => {
	const copies = await service();
	copies.reload();
	copies.write(copy("a"));
	copies.signedOut();
	expect(copies.write(copy("a"))).toBe(true);
	expect(copies.read("a")).toBeNull();
	copies.signedInAgain();
	copies.write(copy("a"));
	expect(copies.read("a")).not.toBeNull();
});

test("copies left by an earlier sign-in are never read", async () => {
	open().write(copy("a"));
	const signedOut = await service(undefined, false);
	signedOut.reload();
	expect(signedOut.read("a")).toBeNull();
	expect(readdirSync(root)).toEqual([]);

	open().write(copy("a"));
	const switched = await service();
	switched.reload();
	const seen: boolean[] = [];
	switched.on("signed-in", (on) => {
		seen.push(on);
		expect(switched.read("a")).toBeNull();
	});
	switched.signedInAgain();
	expect(seen).toEqual([false, true]);
});

test("a quit waits for every window, and not for one that never answers", async () => {
	const copies = await service();
	copies.reload();
	await copies.saveForQuit(10_000);
	copies.on("quit", () => setTimeout(() => copies.windowSaved(), 0));
	copies.on("quit", () => setTimeout(() => copies.windowSaved(), 0));
	await copies.saveForQuit(10_000);
	copies.on("quit", () => {});
	await copies.saveForQuit(5);
});
