import { describe, expect, it } from "bun:test";
import { newerOf } from "./newerOf";

const history = { latest: 3, updatedAt: "2026-12-29T21:28:00Z" };
const listed = { latest: 4, updatedAt: "2026-12-29T21:30:00Z" };

describe("newerOf", () => {
	it("takes the list's version when a tab loaded an older one", () => {
		expect(newerOf(history, listed)).toBe(listed);
		expect(newerOf(listed, history)).toBe(listed);
	});

	it("keeps the older one when the newer has no time", () => {
		expect(newerOf(history, { latest: 4, updatedAt: null })).toBe(history);
	});

	it("takes the only one known", () => {
		expect(newerOf(null, listed)).toBe(listed);
		expect(newerOf(history, undefined)).toBe(history);
		expect(newerOf(null, undefined)).toBeNull();
	});
});
