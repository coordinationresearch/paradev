import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	rmSync,
	utimesSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRelayedCallLog } from "./relayed-call-log";

const line = (route: string) => ({
	user: "user-1",
	machine: "other-home-mac",
	route,
	outcome: "allowed" as const,
	terminal: true,
});

describe("createRelayedCallLog", () => {
	let dir: string;
	let path: string;
	const read = (suffix = "") => readFileSync(`${path}${suffix}`, "utf8");

	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), "fleet-relayed-log-"));
		path = join(dir, "relayed-calls.jsonl");
	});
	afterEach(() => rmSync(dir, { recursive: true, force: true }));

	test("a write touches no file before it returns, and lines keep their order", async () => {
		const log = createRelayedCallLog(path);
		for (const route of ["/a", "/b", "/c"]) log.write(line(route));
		expect(readdirSync(dir)).toEqual([]);
		await log.settled();
		const routes = read()
			.trim()
			.split("\n")
			.map((text) => JSON.parse(text).route);
		expect(routes).toEqual(["/a", "/b", "/c"]);
	});

	test("the log rotates at its size limit and keeps four old files", async () => {
		const log = createRelayedCallLog(path, 1);
		for (let i = 0; i < 7; i++) log.write(line(`/call.${i}`));
		await log.settled();
		expect(read()).toContain("/call.6");
		expect(read(".4")).toContain("/call.2");
		expect(readdirSync(dir)).toHaveLength(5);
	});

	test("processes that rotate at once rotate once and lose no line", async () => {
		writeFileSync(path, "x".repeat(5000));
		writeFileSync(`${path}.1`, "older");
		const logs = Array.from({ length: 8 }, () =>
			createRelayedCallLog(path, 5000),
		);
		for (const [i, log] of logs.entries()) log.write(line(`/call.${i}`));
		await Promise.all(logs.map((log) => log.settled()));

		expect(readdirSync(dir).sort()).toEqual([
			"relayed-calls.jsonl",
			"relayed-calls.jsonl.1",
			"relayed-calls.jsonl.2",
		]);
		expect(read(".1")).toStartWith("xxx");
		expect(read(".2")).toBe("older");
		const written = read() + read(".1");
		for (const i of logs.keys()) expect(written).toContain(`"/call.${i}"`);
	});

	test("a lock left by a dead process delays rotation by one line only", async () => {
		writeFileSync(path, "x".repeat(10));
		writeFileSync(`${path}.lock`, "");
		const old = new Date(Date.now() - 60_000);
		utimesSync(`${path}.lock`, old, old);
		const log = createRelayedCallLog(path, 10);
		log.write(line("/first"));
		log.write(line("/second"));
		await log.settled();
		expect(read(".1")).toContain("/first");
		expect(read()).toContain("/second");
		expect(existsSync(`${path}.lock`)).toBe(false);
	});

	test("a failed rotation still writes the line, and warns once", async () => {
		writeFileSync(path, "x".repeat(10));
		writeFileSync(`${path}.3`, "older");
		mkdirSync(`${path}.4/in-the-way`, { recursive: true });
		const warn = spyOn(console, "warn").mockImplementation(() => {});
		try {
			const log = createRelayedCallLog(path, 10);
			log.write(line("/first"));
			log.write(line("/second"));
			await log.settled();
			expect(warn).toHaveBeenCalledTimes(1);
		} finally {
			warn.mockRestore();
		}
		expect(read()).toContain("/first");
		expect(read()).toContain("/second");
	});
});
