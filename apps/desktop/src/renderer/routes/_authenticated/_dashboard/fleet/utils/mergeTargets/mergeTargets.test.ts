import { describe, expect, test } from "bun:test";
import { mergeTargets } from "./mergeTargets";

const row = (id: string, more = {}) => ({
	id,
	name: `✨ ${id} 🟢 5m`,
	projectId: "fleet",
	hostId: "laptop",
	type: "worktree",
	archivedAt: null,
	...more,
});
const ROWS = [
	row("a"),
	row("b"),
	row("c", { name: "⭐ ✋ ✨ c ⏳ 5m" }),
	row("other project", { projectId: "memo" }),
	row("other Mac", { hostId: "studio" }),
	row("checkout", { type: "local" }),
	row("archived", { archivedAt: 5 }),
	row("loose", { projectId: null }),
	row("loose too", { projectId: null }),
];

describe("mergeTargets", () => {
	test("its project's other sessions on its Mac, the last the user wrote to first", () => {
		expect(mergeTargets(ROWS, "a", { c: 9 })).toEqual([
			{ id: "c", name: "✨ c" },
			{ id: "b", name: "✨ b" },
		]);
	});
	test("nothing for a project's own checkout, a session alone, or one that's gone", () => {
		for (const id of [
			"checkout",
			"other project",
			"other Mac",
			"gone",
			"loose",
		])
			expect(mergeTargets(ROWS, id, {})).toEqual([]);
	});
});
