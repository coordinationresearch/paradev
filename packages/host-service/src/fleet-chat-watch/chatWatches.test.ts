import { afterEach, beforeEach, expect, test } from "bun:test";
import {
	appendFileSync,
	mkdtempSync,
	renameSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createChatWatches } from "./chatWatches";

let dir: string;
let path: string;
let watches: ReturnType<typeof createChatWatches>;
const write = () => appendFileSync(path, "line\n");
const rest = (ms: number) => new Promise((done) => setTimeout(done, ms));

beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), "chat-watches-"));
	path = join(dir, "chat.jsonl");
	writeFileSync(path, "line\n");
	watches = createChatWatches({ gatherMs: 1, gapMs: 1, keepMs: 10_000 });
});
afterEach(() => {
	watches.closeAll();
	rmSync(dir, { recursive: true, force: true });
});

test("a write after the read is told once, and again only after the next read", async () => {
	let told = 0;
	let heard = Promise.withResolvers<void>();
	const read = (size: number) =>
		watches.keep({ terminalId: "t", file: "a", path, size }, () => {
			told++;
			heard.resolve();
		});
	await read(5);
	await rest(20);
	expect(told).toBe(0);
	write();
	await heard.promise;
	write();
	await rest(20);
	expect(told).toBe(1);
	heard = Promise.withResolvers<void>();
	await read(10);
	await heard.promise;
	expect(told).toBe(2);
});

test("a chat nobody reads any more is let go", async () => {
	watches = createChatWatches({ gatherMs: 1, gapMs: 1, keepMs: 5 });
	let told = 0;
	await watches.keep({ terminalId: "t", file: "a", path, size: 5 }, () => {
		told++;
	});
	await rest(30);
	write();
	await rest(20);
	expect(told).toBe(0);
});

test("a file that moved is watched where it is now", async () => {
	let isHeard = false;
	const read = () =>
		watches.keep({ terminalId: "t", file: "a", path, size: 5 }, () => {
			isHeard = true;
		});
	await read();
	const moved = join(dir, "moved.jsonl");
	renameSync(path, moved);
	path = moved;
	await read();
	// A busy Mac can start the watch after the first write.
	for (let tries = 0; tries < 100 && !isHeard; tries++) {
		write();
		await rest(20);
	}
	expect(isHeard).toBe(true);
});

test("a file that is gone breaks nothing", async () => {
	rmSync(path);
	await watches.keep({ terminalId: "t", file: "a", path, size: 5 }, () => {});
});
