import { describe, expect, test } from "bun:test";
import { projectTargets } from "./projectTargets";

const row = (id: string, projectId: string | null, more = {}) => ({
	id,
	projectId,
	hostId: "laptop",
	type: "worktree",
	...more,
});
const ROWS = [
	row("a", "fleet"),
	row("b", "brain"),
	row("c", "memo"),
	row("c2", "memo", { hostId: "studio" }),
	row("checkout", "fleet", { type: "local" }),
	row("loose", null),
];
const PROJECTS = ["website", "memo", "fleet", "core", "brain", "old"].map(
	(id) => ({ id, name: id }),
);
const ids = (id: string, times = {}) => {
	const { shown, hidden } = projectTargets(
		PROJECTS,
		ROWS,
		id,
		times,
		(project) => project === "old",
	);
	return [shown.map((project) => project.id), hidden.map(({ id }) => id)];
};

describe("projectTargets", () => {
	test("the other projects, the one the user wrote in last first, then by name", () => {
		expect(ids("a", { a: 9, b: 1, c2: 5 })).toEqual([
			["memo", "brain", "core", "website"],
			["old"],
		]);
	});
	test("nothing for a project's own checkout, a session in no project, or one that's gone", () => {
		for (const id of ["checkout", "loose", "gone"])
			expect(ids(id)).toEqual([[], []]);
	});
});
