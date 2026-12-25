import { describe, expect, test } from "bun:test";
import type { RowSection } from "../rowPlaces";
import { pickRowStep } from "./rowStep";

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
});
