import { expect, test } from "bun:test";
import type { RowPlace } from "../rowPlaces";
import { openSectionOf } from ".";

const copies = { priority: ["a"], recent: ["b"], queue: ["a", "b"] };
const at = (section: RowPlace["section"], id: string): RowPlace => ({
	section,
	id,
	index: 0,
});

test("the copy the user used is the one marked", () => {
	expect(openSectionOf([at("queue", "a")], copies, "a")).toBe("queue");
	expect(openSectionOf([at("lanes", "a")], copies, "a")).toBe("lanes");
});

test("a session's own row is marked when no copy was used, or it left", () => {
	expect(openSectionOf([], copies, "a")).toBe("lanes");
	expect(openSectionOf([at("recent", "a")], copies, "a")).toBe("lanes");
	expect(openSectionOf([at("queue", "b")], copies, "a")).toBe("lanes");
});
