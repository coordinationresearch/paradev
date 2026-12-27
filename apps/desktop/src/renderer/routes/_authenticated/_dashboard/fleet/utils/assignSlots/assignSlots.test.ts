import { describe, expect, test } from "bun:test";
import type { QueueItem } from "../queue";
import { assignSlots, EMPTY_SLOTS, type Slots } from "./assignSlots";

const item = (
	id: string,
	level: number,
	extra: Partial<QueueItem> = {},
): QueueItem => ({
	id,
	hostId: "mac",
	reachable: true,
	stage: level === 1 ? "quick" : "running",
	priority: null,
	title: id,
	tag: "",
	level,
	score: 0,
	since: null,
	...extra,
});
const assign = (
	slots: Slots,
	ranked: QueueItem[],
	held: string[] = [],
	skipped: Record<string, string> = {},
	pinned: Slots = EMPTY_SLOTS,
) =>
	assignSlots({
		slots,
		ranked,
		held: new Set(held),
		skipped: new Map(Object.entries(skipped)),
		pinned,
	});

describe("assignSlots", () => {
	test("fills from the top of the queue, skipping Macs that don't answer", () => {
		const ranked = [
			item("a", 1),
			item("b", 1, { reachable: false }),
			item("c", 1),
			item("d", 4),
			item("e", 4),
			item("f", 4),
		];
		expect(assign(EMPTY_SLOTS, ranked)).toEqual(["a", "c", "d", "e"]);
	});

	test("leaves a slot empty when nothing is left", () => {
		expect(assign(EMPTY_SLOTS, [item("a", 1)])).toEqual([
			"a",
			null,
			null,
			null,
		]);
	});

	test("a new order inside a level moves nothing", () => {
		const shown = ["a", "b", "c", "d"];
		const ranked = ["e", "d", "c", "b", "a"].map((id) => item(id, 1));
		expect(assign(shown, ranked)).toBe(shown);
	});

	test("a higher level takes the lowest tile that isn't held", () => {
		const ranked = [
			item("new", 1),
			item("a", 4),
			item("b", 4),
			item("c", 4),
			item("d", 4),
		];
		expect(assign(["d", "a", "b", "c"], ranked)).toEqual([
			"new",
			"a",
			"b",
			"c",
		]);
		expect(assign(["d", "a", "b", "c"], ranked, ["d"])).toEqual([
			"d",
			"a",
			"b",
			"new",
		]);
		const all = ["d", "a", "b", "c"];
		expect(assign(all, ranked, all)).toBe(all);
	});

	test("two arrivals take two tiles, and never each other's", () => {
		const ranked = [
			item("n1", 1),
			item("n2", 1),
			item("a", 4),
			item("b", 4),
			item("c", 4),
			item("d", 4),
		];
		expect(assign(["a", "b", "c", "d"], ranked)).toEqual([
			"a",
			"b",
			"n2",
			"n1",
		]);
	});

	test("a skipped workspace stays out until its stage changes", () => {
		const ranked = [item("a", 1), item("b", 4)];
		expect(assign(EMPTY_SLOTS, ranked, [], { a: "quick" })).toEqual([
			"b",
			null,
			null,
			null,
		]);
		expect(assign(EMPTY_SLOTS, ranked, [], { a: "review" })).toEqual([
			"a",
			"b",
			null,
			null,
		]);
	});

	test("a workspace that left the queue gives up its slot unless held", () => {
		const ranked = [item("b", 4)];
		expect(assign(["gone", null, null, null], ranked)).toEqual([
			"b",
			null,
			null,
			null,
		]);
		expect(assign(["gone", null, null, null], ranked, ["gone"])).toEqual([
			"gone",
			"b",
			null,
			null,
		]);
	});

	test("an unreachable tile gives way to anything", () => {
		const ranked = [
			item("a", 1, { reachable: false }),
			item("b", 1),
			item("c", 1),
			item("d", 1),
			item("e", 5),
		];
		expect(assign(["a", "b", "c", "d"], ranked)).toEqual(["e", "b", "c", "d"]);
	});

	test("a pinned tile keeps its session, even for an urgent one", () => {
		const ranked = [item("urgent", 0), item("a", 1), item("b", 4)];
		const pinned = [null, "b", null, null];
		expect(assign(["a", "b", null, null], ranked, [], {}, pinned)).toEqual([
			"a",
			"b",
			"urgent",
			null,
		]);
		const full = [
			item("urgent", 0),
			...["a", "b", "c", "d"].map((id) => item(id, 1)),
		];
		expect(
			assign(["a", "b", "c", "d"], full, [], {}, [null, null, null, "d"]),
		).toEqual(["a", "b", "urgent", "d"]);
	});

	test("a pin moves its session to the pinned tile and outlasts the queue", () => {
		const ranked = [item("a", 1), item("b", 1)];
		const pinned = [null, null, "a", "gone"];
		expect(assign(["a", "b", null, null], ranked, [], {}, pinned)).toEqual([
			null,
			"b",
			"a",
			"gone",
		]);
	});
});
