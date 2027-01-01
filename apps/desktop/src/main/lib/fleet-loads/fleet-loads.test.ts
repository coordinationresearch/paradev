import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	type FleetLoad,
	FleetLoadBoard,
	ownReading,
	readLoads,
} from "./fleet-loads";

const HOSTS = { Mac64: { host_id: "m" }, Server: { host_id: "s" } };
const reading = (load: number[], ts = 1000, cores = 10) => ({
	ts,
	data: { cores, load },
});

describe("readLoads", () => {
	const levelAt = (one: number, five = 0) =>
		readLoads({ Mac64: reading([one, five, 0]) }, HOSTS, 1000)[0]?.level;

	test("turns at 2 and 4 per core", () => {
		expect(levelAt(19.9)).toBe("ok");
		expect(levelAt(20)).toBe("busy");
		expect(levelAt(39.9)).toBe("busy");
		expect(levelAt(40)).toBe("overloaded");
	});

	test("takes the higher of the 1 and 5 minute loads, not the 15", () => {
		expect(levelAt(5, 40)).toBe("overloaded");
		expect(readLoads({ Mac64: reading([5, 6, 90]) }, HOSTS, 1000)).toEqual([
			{ hostId: "m", perCore: 0.6, level: "ok" },
		]);
	});

	test("the number shown never reaches a line the color hasn't", () => {
		const [below] = readLoads({ Mac64: reading([39.9, 0, 0]) }, HOSTS, 1000);
		expect(below).toMatchObject({ perCore: 3.9, level: "busy" });
	});

	test("a negative load is no reading", () => {
		expect(levelAt(-1, 5)).toBeUndefined();
	});

	test("leaves out an old, unreadable or unlisted Mac", () => {
		const loads = {
			Mac64: reading([1, 1, 1], 900),
			Server: { ts: 1000, data: null },
			Gone: reading([1, 1, 1], 900),
		};
		expect(readLoads(loads, HOSTS, 991)).toEqual([]);
		expect(readLoads(loads, HOSTS, 990).map((l) => l.hostId)).toEqual(["m"]);
	});
});

describe("ownReading", () => {
	const hosts = {
		Laptop: { host_id: "p", hostnames: ["Mac128", "MacBook-Pro"] },
		Mac64: { host_id: "m", hostnames: ["Mac64"] },
	};

	test("is this Mac's, by any of its names", () => {
		const own = ownReading(hosts, "MacBook-Pro.local", [16, 48, 0], 16, 1000);
		expect(readLoads(own, hosts, 1000)).toEqual([
			{ hostId: "p", perCore: 3, level: "busy" },
		]);
	});

	test("is nothing on a Mac the list doesn't have", () => {
		expect(ownReading(hosts, "Studio32", [1, 1, 1], 16, 1000)).toEqual({});
	});
});

describe("FleetLoadBoard", () => {
	let dir: string;
	let board: FleetLoadBoard;
	let sent: FleetLoad[][];
	const write = (name: string, value: string) =>
		writeFileSync(join(dir, name), value);

	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), "fleet-loads-"));
		write("hosts.json", JSON.stringify(HOSTS));
		board = new FleetLoadBoard(
			join(dir, "loads.json"),
			join(dir, "hosts.json"),
		);
		sent = [];
		board.on("loads", (loads) => sent.push(loads));
	});
	afterEach(() => rmSync(dir, { recursive: true }));

	test("sends changes only, and drops a reading once it is old", () => {
		board.scan(() => 1000);
		expect(sent).toEqual([]);
		write("loads.json", JSON.stringify({ Mac64: reading([50, 0, 0]) }));
		board.scan(() => 1000);
		board.scan(() => 1005);
		expect(sent).toHaveLength(1);
		expect(sent[0]?.[0]?.level).toBe("overloaded");
		board.scan(() => 1091);
		expect(sent[1]).toEqual([]);
	});

	test("a reading written during a scan isn't taken for one from the future", () => {
		const put = (ts: number) =>
			write("loads.json", JSON.stringify({ Mac64: reading([50, 0, 0], ts) }));
		put(1000);
		board.scan(() => {
			put(1001);
			return 1000;
		});
		expect(sent).toHaveLength(1);
	});

	test("a half-written file keeps the last readings until they are old", () => {
		write("loads.json", JSON.stringify({ Mac64: reading([50, 0, 0]) }));
		board.scan(() => 1000);
		write("loads.json", '{"Mac64": {');
		board.scan(() => 1010);
		expect(sent).toHaveLength(1);
		board.scan(() => 1091);
		expect(sent[1]).toEqual([]);
	});
});
