import { describe, expect, it } from "bun:test";
import { shownVersion } from "./shownVersion";

const revision = (n: number, committedAt: string) => ({
	revision: n,
	publish: `p-${n}`,
	title: "Plan",
	committedAt,
});
const history = {
	revisions: [
		revision(1, "2026-12-20T10:00:00Z"),
		revision(2, "2026-12-24T10:00:00Z"),
	],
	queued: [{ publish: "p-3", title: "Plan", queuedAt: "2026-12-25T10:00:00Z" }],
};

describe("shownVersion", () => {
	it("gives the shown version its own time, an older one too", () => {
		expect(shownVersion(history, { publish: "p-2" })).toEqual({
			version: 2,
			at: new Date("2026-12-24T10:00:00Z"),
		});
		expect(shownVersion(history, { publish: "p-1" })).toEqual({
			version: 1,
			at: new Date("2026-12-20T10:00:00Z"),
		});
	});

	it("gives a queued one its time, then its number once it has one", () => {
		expect(shownVersion(history, { publish: "p-3" })).toEqual({
			version: null,
			at: new Date("2026-12-25T10:00:00Z"),
		});
		const later = {
			revisions: [...history.revisions, revision(3, "2026-12-25T10:01:00Z")],
			queued: [],
		};
		expect(shownVersion(later, { publish: "p-3" })).toEqual({
			version: 3,
			at: new Date("2026-12-25T10:01:00Z"),
		});
	});

	it("says nothing it doesn't know", () => {
		expect(shownVersion(history, null)).toBeNull();
		expect(shownVersion(history, { publish: "p-9" })).toBeNull();
		const odd = { revisions: [revision(1, "soon")], queued: [] };
		expect(shownVersion(odd, { publish: "p-1" })).toBeNull();
	});
});
