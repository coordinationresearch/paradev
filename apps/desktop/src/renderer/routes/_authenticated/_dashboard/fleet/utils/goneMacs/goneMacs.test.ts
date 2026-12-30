import { expect, test } from "bun:test";
import {
	GONE_AFTER_MS,
	idsOnGoneMacs,
	nextAbsent,
	PAST_LOADS_MS,
	SILENT_AFTER_MS,
	settleAbsent,
} from "./goneMacs";

const online = { hostId: "mac", isOnline: true, isAbsent: false };
const absent = { hostId: "mac", isOnline: false, isAbsent: true };
const silent = { hostId: "mac", isOnline: false, isAbsent: false };

const NONE: ReadonlySet<string> = new Set();
const GONE = new Set(["mac"]);

test("counts from the relay's first word that a Mac is absent", () => {
	const first = nextAbsent(new Map(), [absent], NONE, 100);
	expect(first.get("mac")).toBe(100);
	expect(nextAbsent(first, [absent], NONE, 200).get("mac")).toBe(100);
});

test("this Mac's own internet going down turns no Mac gone, and brings none back", () => {
	expect(nextAbsent(new Map(), [silent], NONE, 100).size).toBe(0);
	const known = new Map([["mac", 100]]);
	expect(nextAbsent(known, [silent], NONE, 200).size).toBe(0);
	expect(nextAbsent(known, [silent], GONE, 200).get("mac")).toBe(100);
});

test("only the sessions of a gone Mac that isn't back yet count as gone", () => {
	const rows = [
		{ id: "gray", hostId: "mac", hostIsOnline: false },
		{ id: "just-back", hostId: "mac", hostIsOnline: true },
		{ id: "elsewhere", hostId: "other", hostIsOnline: false },
	];
	expect([...idsOnGoneMacs(rows, GONE)]).toEqual(["gray"]);
});

test("a Mac that answers, or left the list, is no longer absent", () => {
	const known = new Map([["mac", 100]]);
	expect(nextAbsent(known, [online], GONE, 200).size).toBe(0);
	expect(nextAbsent(known, [], GONE, 200).size).toBe(0);
});

test("a Mac is silent after 10 minutes, or as soon as it's gone when it never answered", () => {
	const absent = new Map([
		["seen", 0],
		["unseen", 0],
	]);
	const at = (now: number) => {
		const { gone, silent, next } = settleAbsent(absent, new Set(["seen"]), now);
		return [[...gone], [...silent], next];
	};
	expect(at(0)).toEqual([[], [], GONE_AFTER_MS]);
	expect(at(GONE_AFTER_MS)).toEqual([
		["seen", "unseen"],
		["unseen"],
		PAST_LOADS_MS - GONE_AFTER_MS,
	]);
	expect(at(SILENT_AFTER_MS)).toEqual([
		["seen", "unseen"],
		["seen", "unseen"],
		null,
	]);
});

test("a load reading counts only once it can't be from before the Mac went", () => {
	const at = (now: number) =>
		settleAbsent(new Map([["mac", 0]]), new Set(["mac"]), now);
	expect([...at(PAST_LOADS_MS - 1).pastLoads]).toEqual([]);
	expect([...at(PAST_LOADS_MS).pastLoads]).toEqual(["mac"]);
	expect(at(PAST_LOADS_MS).next).toBe(SILENT_AFTER_MS - PAST_LOADS_MS);
});
