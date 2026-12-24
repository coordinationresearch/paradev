import { describe, expect, test } from "bun:test";
import { createLiveTerminals } from "./liveTerminals";

describe("liveTerminals", () => {
	test("records readings with the connection they came over and every id listed", () => {
		const live = createLiveTerminals();
		live.setConnection("h", 100);
		live.record("h", new Set(["a", "b"]), 200);
		live.record("h", new Set(["c"]), 300);
		const host = live.hosts().get("h");
		expect(host?.readings.map((r) => r.connectedAt)).toEqual([100, 100]);
		expect([...(host?.listed ?? [])].sort()).toEqual(["a", "b", "c"]);
	});

	test("marks a drop to under half on the same connection, and the reading after it", () => {
		const live = createLiveTerminals();
		live.setConnection("h", 0);
		live.record("h", new Set(["a", "b", "c", "d"]), 1);
		live.record("h", new Set(["a"]), 2);
		live.record("h", new Set(["a"]), 3);
		live.record("h", new Set(["a"]), 4);
		expect(live.readings("h").map((r) => r.suspect)).toEqual([
			false,
			true,
			true,
			false,
		]);
	});

	test("a connection change shows in the view and tells listeners", () => {
		const live = createLiveTerminals();
		let calls = 0;
		live.subscribe(() => {
			calls++;
		});
		live.setConnection("h", 100);
		expect(live.hosts().get("h")?.connectedAt).toBe(100);
		live.setConnection("h", 100);
		live.setConnection("h", null);
		expect(live.hosts().get("h")?.connectedAt).toBeNull();
		expect(calls).toBe(2);
	});

	test("a reading while the connection is down never counts toward a miss", () => {
		const live = createLiveTerminals();
		live.setConnection("h", null);
		expect(live.record("h", new Set(), 5).connectedAt).toBeNull();
	});

	test("keeps exits and tells listeners", () => {
		const live = createLiveTerminals();
		let calls = 0;
		const stop = live.subscribe(() => {
			calls++;
		});
		live.exit("h", "t", 10);
		stop();
		live.exit("h", "u", 11);
		expect(calls).toBe(1);
		expect(live.hosts().get("h")?.exits.get("t")).toBe(10);
	});

	test("keeps the last fifteen minutes of readings", () => {
		const live = createLiveTerminals();
		for (let i = 0; i <= 20; i++) live.record("h", new Set(["a"]), i * 60_000);
		expect(live.readings("h")).toHaveLength(16);
		expect(live.readings("h")[0]?.at).toBe(5 * 60_000);
	});

	test("keeps at most 200 readings, however close together", () => {
		const live = createLiveTerminals();
		for (let i = 0; i < 250; i++) live.record("h", new Set(["a"]), i * 100);
		expect(live.readings("h")).toHaveLength(200);
		expect(live.readings("h")[0]?.at).toBe(5_000);
	});

	test("a reading that lists a terminal after its exit forgets the exit", () => {
		const live = createLiveTerminals();
		live.exit("h", "t", 10);
		live.record("h", new Set(["u"]), 20);
		expect(live.hosts().get("h")?.exits.has("t")).toBe(true);
		live.record("h", new Set(["t"]), 30);
		expect(live.hosts().get("h")?.exits.has("t")).toBe(false);
	});
});
