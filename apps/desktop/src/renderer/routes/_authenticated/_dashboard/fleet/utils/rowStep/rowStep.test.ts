import { describe, expect, test } from "bun:test";
import type { RowPlace, RowSection } from "../rowPlaces";
import { stepSpotOf } from "../stepSpot";
import { pickRowStep as pickFromSpot } from "./rowStep";

/** The step from `from`, with the spot the sidebar would show for it. */
const pickRowStep = (
	copies: Parameters<typeof pickFromSpot>[0],
	lanes: string[],
	id: string,
	from: RowPlace | null,
	direction: 1 | -1,
	canOpen: Parameters<typeof pickFromSpot>[6],
) => {
	const spot = stepSpotOf({
		copies,
		lanes: lanes.filter((row) => canOpen({ section: "lanes", id: row })),
		laneFolders: new Map(),
		openId: id,
		places: from ? [from] : [],
	});
	return pickFromSpot(copies, lanes, id, from, spot, direction, canOpen);
};

const none = { priority: [], recent: [], queue: [] };
const ids = ["a", "b", "c", "d", "e"];
const step = (from: string, direction: 1 | -1, shown: string) =>
	pickRowStep(none, ids, from, null, direction, (row) => shown.includes(row.id))
		?.id;

describe("the lanes", () => {
	test("open the next or previous row, wrapping at the ends", () => {
		expect(step("b", 1, "abcde")).toBe("c");
		expect(step("b", -1, "abcde")).toBe("a");
		expect(step("e", 1, "abcde")).toBe("a");
		expect(step("a", -1, "abcde")).toBe("e");
	});

	test("pass over rows that aren't on screen", () => {
		expect(step("a", 1, "ade")).toBe("d");
		expect(step("d", -1, "ade")).toBe("a");
		expect(step("a", -1, "abc")).toBe("c");
	});

	test("start at its own place from a row that isn't on screen", () => {
		expect(step("c", 1, "abde")).toBe("d");
		expect(step("c", -1, "abde")).toBe("b");
	});

	test("go on from where the user answered it once its row is folded away", () => {
		// "a" was answered in Quick, and went to a closed folder below "d".
		const lanes = ["b", "c", "d", "a", "e"];
		const answered = (around: string[], direction: 1 | -1, shown = "bcde") =>
			pickRowStep(
				none,
				lanes,
				"a",
				{ section: "lanes", id: "a", index: -1, around },
				direction,
				(row) => shown.includes(row.id),
			)?.id;
		expect(answered(["a", "b", "c", "d", "e"], 1)).toBe("b");
		expect(answered(["b", "a", "c", "d", "e"], 1)).toBe("c");
		expect(answered(["b", "a", "c", "d", "e"], -1)).toBe("b");
		expect(answered(["b", "a", "c", "d", "e"], 1, "bde")).toBe("d");
		expect(answered(["b", "c", "d", "e", "a"], 1)).toBe("b");
		expect(answered(["b", "c", "d", "e", "a"], -1)).toBe("e");
		// Still on screen, so from its own row.
		expect(answered(["a", "b", "c", "d", "e"], 1, "abcde")).toBe("e");
	});

	test("start at the near end from a workspace not listed", () => {
		expect(step("x", 1, "bcd")).toBe("b");
		expect(step("x", -1, "bcd")).toBe("d");
	});

	test("stay put when no other row is on screen", () => {
		expect(step("a", 1, "a")).toBeUndefined();
		expect(pickRowStep(none, [], "a", null, -1, () => true)).toBeNull();
	});
});

describe("Priority, Recent and Queue", () => {
	const copies = {
		priority: ["p"],
		recent: ["c", "a"],
		queue: ["d", "b", "c"],
	};
	const from = (
		id: string,
		section: RowSection,
		direction: 1 | -1,
		index = -1,
	) => {
		const row = pickRowStep(
			copies,
			["a", "b", "c", "d", "p"],
			id,
			{ section, id, index },
			direction,
			() => true,
		);
		return row && `${row.section} ${row.id}`;
	};

	test("go on from the copy the user is on", () => {
		expect(from("d", "queue", 1)).toBe("queue b");
		expect(from("c", "queue", -1)).toBe("queue b");
		expect(from("c", "recent", 1)).toBe("recent a");
		expect(from("c", "lanes", 1)).toBe("lanes d");
	});

	test("run into each other and the lanes, in the order on screen", () => {
		expect(from("p", "priority", 1)).toBe("recent c");
		expect(from("a", "recent", 1)).toBe("queue d");
		expect(from("c", "queue", 1)).toBe("lanes a");
		expect(from("p", "lanes", 1)).toBe("recent c");
		expect(from("a", "lanes", -1)).toBe("queue c");
	});

	test("a session that left Queue steps from the gap it left", () => {
		expect(from("a", "queue", 1, 1)).toBe("queue b");
		expect(from("a", "queue", -1, 1)).toBe("queue d");
		expect(from("a", "queue", 1, 0)).toBe("queue d");
		expect(from("a", "queue", -1, 9)).toBe("queue c");
	});

	test("the row that took the top of the list is next", () => {
		expect(from("gone", "priority", 1, 0)).toBe("priority p");
	});

	test("rows being deleted are passed over but keep their place", () => {
		const row = pickRowStep(
			{ ...none, queue: ["deleting", "b", "c"] },
			["a"],
			"a",
			{ section: "queue", id: "a", index: 1 },
			1,
			({ id }) => id !== "deleting",
		);
		expect(row).toEqual({ section: "queue", id: "b" });
	});

	test("the last session to leave Queue steps to the row under it", () => {
		const row = pickRowStep(
			none,
			["b", "a", "c"],
			"a",
			{ section: "queue", id: "a", index: 0 },
			1,
			() => true,
		);
		expect(row).toEqual({ section: "lanes", id: "b" });
	});

	test("a row folded away with all below it steps from the row above", () => {
		const step = (direction: 1 | -1) =>
			pickRowStep(
				none,
				["a", "b", "c", "d", "e"],
				"b",
				{ section: "lanes", id: "b", index: -1, around: ["a", "b", "c"] },
				direction,
				({ id }) => id !== "b" && id !== "c",
			)?.id;
		expect(step(-1)).toBe("a");
		expect(step(1)).toBe("d");
	});

	test("both ways go on from the one spot after a reorder", () => {
		const step = (direction: 1 | -1) =>
			pickRowStep(
				none,
				["c", "a", "d", "b"],
				"b",
				{ section: "lanes", id: "b", index: -1, around: ["a", "b", "c", "d"] },
				direction,
				({ id }) => id !== "b",
			)?.id;
		expect(step(1)).toBe("c");
		expect(step(-1)).toBe("d");
	});

	test("one the user answered in Queue steps from where it was, though it sorted to the end", () => {
		const step = (direction: 1 | -1, index: number) =>
			pickRowStep(
				{ ...none, queue: ["x", "y", "z", "a"] },
				["a", "p"],
				"a",
				{ section: "queue", id: "a", index, isAnswered: true },
				direction,
				() => true,
			)?.id;
		expect(step(1, 1)).toBe("y");
		expect(step(-1, 1)).toBe("x");
		expect(step(1, 0)).toBe("x");
	});

	test("a row new beside the spot is stepped to, not over", () => {
		const step = (direction: 1 | -1) =>
			pickRowStep(
				none,
				["x", "new", "y", "a"],
				"a",
				{
					section: "lanes",
					id: "a",
					index: -1,
					around: ["x", "a", "y"],
					isAnswered: true,
				},
				direction,
				() => true,
			)?.id;
		expect(step(-1)).toBe("new");
		expect(step(1)).toBe("y");
	});

	test("one that moved up its list steps from where it was", () => {
		const step = (direction: 1 | -1) =>
			pickRowStep(
				{ ...none, recent: ["a", "x", "y", "z"] },
				[],
				"a",
				{ section: "recent", id: "a", index: 2, isAnswered: true },
				direction,
				() => true,
			)?.id;
		expect(step(1)).toBe("z");
		expect(step(-1)).toBe("y");
	});

	test("one the user answered into an open folder steps from where it was", () => {
		const step = pickRowStep(
			none,
			["b", "c", "running", "a", "next project"],
			"a",
			{
				section: "lanes",
				id: "a",
				index: -1,
				around: ["a", "b", "c", "running", "next project"],
				isAnswered: true,
			},
			1,
			() => true,
		);
		expect(step?.id).toBe("b");
	});
});
