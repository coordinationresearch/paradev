import { expect, test } from "bun:test";
import { hasEarlierPlace, movedSessions } from "./movedSessions";

const session = (
	id: string,
	branch: string,
	archivedAt: number | null = null,
	type: "worktree" | "local" = "worktree",
) => ({ id, projectId: "shop", branch, type, archivedAt });

test("an archived session is followed to the one on its branch", () => {
	const moved = movedSessions([
		session("old", "icons", 1),
		session("older", "icons", 1),
		session("now", "icons"),
		session("closed", "pages", 1),
	]);
	expect([...moved]).toEqual([
		["old", "now"],
		["older", "now"],
	]);
});

test("a branch that says nothing about one session moves nobody", () => {
	const moved = movedSessions([
		session("a", "icons", 1),
		session("b", "icons"),
		session("c", "icons"),
		session("d", "main", 1, "local"),
		session("e", "main", null, "local"),
	]);
	expect(moved.size).toBe(0);
});

test("a session that moved here had an earlier place, whether or not the old one is archived yet", () => {
	const HOUR = 3_600_000;
	const made = (at: number, ...rest: Parameters<typeof session>) => ({
		...session(...rest),
		createdAt: new Date(at),
		hostId: "studio",
	});
	const now = { ...made(10 * HOUR, "now", "icons"), hostId: "laptop" };
	const cameFrom = (...others: (typeof now)[]) =>
		hasEarlierPlace(now, [now, ...others]);
	expect(cameFrom(made(HOUR, "old", "icons", 10 * HOUR + 5000))).toBe(true);
	expect(cameFrom(made(HOUR, "old", "icons", 10 * HOUR - 5000))).toBe(true);
	expect(cameFrom(made(HOUR, "old", "icons"))).toBe(true);
	expect(cameFrom(made(HOUR, "reused", "icons", 2 * HOUR))).toBe(false);
	expect(cameFrom(made(11 * HOUR, "later", "icons"))).toBe(false);
	expect(cameFrom(made(HOUR, "other", "pages"))).toBe(false);
	const sameMac = { ...made(HOUR, "beside", "icons"), hostId: "laptop" };
	expect(cameFrom(sameMac)).toBe(false);
	const local = {
		...made(10 * HOUR, "here", "main", null, "local"),
		hostId: "laptop",
	};
	expect(
		hasEarlierPlace(local, [local, made(HOUR, "b", "main", null, "local")]),
	).toBe(false);
});
