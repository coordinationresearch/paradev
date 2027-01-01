import { describe, expect, test } from "bun:test";
import type { QueueItem } from "../queue";
import { type Holds, trackHolds } from "./trackHolds";

const item = (stage: QueueItem["stage"], reachable = true): QueueItem => ({
	id: "a",
	hostId: "mac",
	reachable,
	stage,
	priority: null,
	title: "a",
	tag: "",
	level: 1,
	score: 0,
	since: null,
});

function run(
	steps: { at: number; item?: QueueItem; focused?: boolean }[],
): boolean {
	let holds: Holds = new Map();
	let held = new Set<string>();
	for (const step of steps) {
		({ holds, held } = trackHolds({
			holds,
			shown: ["a"],
			items: new Map(step.item ? [["a", step.item]] : []),
			focusedId: step.focused ? "a" : null,
			now: step.at,
		}));
	}
	return held.has("a");
}

describe("trackHolds", () => {
	test("holds while focused and for 20 s after", () => {
		const quick = item("quick");
		expect(run([{ at: 0, item: quick }])).toBe(false);
		expect(run([{ at: 0, item: quick, focused: true }])).toBe(true);
		expect(
			run([
				{ at: 0, item: quick, focused: true },
				{ at: 19_000, item: quick },
			]),
		).toBe(true);
		expect(
			run([
				{ at: 0, item: quick, focused: true },
				{ at: 20_000, item: quick },
			]),
		).toBe(false);
	});

	test("notes when the user answered, and forgets it once it asks again", () => {
		let holds: Holds = new Map();
		const at = (now: number, stage: QueueItem["stage"]) => {
			({ holds } = trackHolds({
				holds,
				shown: ["a"],
				items: new Map([["a", item(stage)]]),
				focusedId: null,
				now,
			}));
			return holds.get("a")?.answeredAt;
		};
		expect(at(0, "running")).toBeNull();
		expect(at(1_000, "quick")).toBeNull();
		expect(at(2_000, "running")).toBe(2_000);
		expect(at(3_000, "running")).toBe(2_000);
		expect(at(4_000, "review")).toBeNull();
	});

	test("holds an unreachable Mac's tile for a minute, focused or not", () => {
		const gone = item("quick", false);
		expect(run([{ at: 0, item: gone }])).toBe(true);
		expect(
			run([
				{ at: 0, item: gone },
				{ at: 60_000, item: gone, focused: true },
			]),
		).toBe(false);
	});
});
