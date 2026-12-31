import { describe, expect, test } from "bun:test";
import type { DashboardSidebarProjectChild } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import {
	makeProject,
	makeSection,
	makeWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/testProjectFixtures";
import {
	keepPlaces,
	type LeavingRows,
	LINGER_MS,
	lanePlaces,
	movedRows,
	NOT_LEAVING,
	nextLeaving,
	rowSpots,
	type SidebarRows,
	showArrivals,
	withArrivals,
} from "./leavingRows";

const QUICK = "✋ quick";
const REVIEW = "👀 review";
const RUNNING = "🏃 running";
const workspace = (id: string, name = `🐛 ${id}`) =>
	makeWorkspace({ id, name });

/** One project with these folders, by the ids of their rows; a row can have a name of its own. */
function sidebar(
	folders: Record<string, (string | [id: string, name: string])[]>,
	extra: Partial<SidebarRows> = {},
): SidebarRows {
	const children = Object.entries(folders).map(
		([name, rows]): DashboardSidebarProjectChild => ({
			type: "section",
			section: makeSection({
				id: name,
				name,
				workspaces: rows.map((row) =>
					typeof row === "string" ? workspace(row) : workspace(...row),
				),
			}),
		}),
	);
	return {
		groups: [makeProject({ id: "p", name: "p", children })],
		pinnedWorkspaces: [],
		sessionWorkspaces: [],
		sessionChildren: [],
		...extra,
	};
}

const lists = ({ groups }: SidebarRows) =>
	Object.fromEntries(lanePlaces(groups, false));

function step(
	before: SidebarRows,
	after: SidebarRows,
	{
		leaving = NOT_LEAVING,
		now = 0,
		isPaused = false,
		isOnScreen = true,
		isMovedByHand = false,
	}: {
		leaving?: LeavingRows;
		now?: number;
		isPaused?: boolean;
		isOnScreen?: boolean;
		isMovedByHand?: boolean;
	} = {},
): LeavingRows {
	return nextLeaving({
		leaving,
		before: rowSpots(before),
		after: rowSpots(after),
		now,
		isPaused,
		isOnScreen: () => isOnScreen,
		isMovedByHand: () => isMovedByHand,
	});
}

const asked = sidebar({ [QUICK]: ["a", "b", "c"], [RUNNING]: ["d"] });
const answered = sidebar({ [QUICK]: ["a", "c"], [RUNNING]: ["b", "d"] });
const reviewing = sidebar({
	[QUICK]: ["a", "c"],
	[REVIEW]: ["b"],
	[RUNNING]: ["d"],
});

describe("nextLeaving", () => {
	test("a row whose stage changes leaves 5 seconds later", () => {
		const leaving = step(asked, answered);
		expect([...leaving.keys()]).toEqual(["b"]);
		const later = (now: number) => step(answered, answered, { leaving, now });
		expect(later(LINGER_MS - 1)).toBe(leaving);
		expect(later(LINGER_MS)).toBe(NOT_LEAVING);
	});

	test("a second change keeps the first one's time", () => {
		const leaving = step(asked, answered);
		const second = step(answered, reviewing, { leaving, now: 4_000 });
		expect(second).toBe(leaving);
		expect(step(reviewing, reviewing, { leaving, now: LINGER_MS }).size).toBe(
			0,
		);
	});

	test("a row back at its old stage is in its place", () => {
		const leaving = step(asked, answered);
		expect(step(answered, asked, { leaving, now: 1_000 }).size).toBe(0);
	});

	test("under the pointer a row outlasts its time", () => {
		const leaving = step(asked, answered);
		expect(
			step(answered, answered, { leaving, now: 60_000, isPaused: true }),
		).toBe(leaving);
	});

	test("a row the user can't see, moved himself, or closed goes at once", () => {
		expect(step(asked, answered, { isOnScreen: false }).size).toBe(0);
		expect(step(asked, answered, { isMovedByHand: true }).size).toBe(0);
		const closed = sidebar({ [QUICK]: ["a", "c"], [RUNNING]: ["d"] });
		const leaving = step(asked, answered);
		expect(step(answered, closed, { leaving }).size).toBe(0);
	});

	test("a row the user marks or pins goes at once", () => {
		const leaving = step(asked, answered);
		const marked = sidebar({
			[QUICK]: ["a", "c"],
			[RUNNING]: [["b", "🚨 🐛 b"], "d"],
		});
		expect(step(answered, marked, { leaving }).size).toBe(0);
		const pinned = sidebar(
			{ [QUICK]: ["a", "c"], [RUNNING]: ["d"] },
			{
				pinnedWorkspaces: [
					{
						...workspace("b", "🏃 🐛 b"),
						projectName: "p",
						projectIconUrl: null,
					},
				],
			},
		);
		expect(step(answered, pinned, { leaving }).size).toBe(0);
	});

	test("a new countdown is no new stage", () => {
		const next = sidebar({
			[QUICK]: ["a", ["b", "🐛 b ⏳ 2m"], "c"],
			[RUNNING]: ["d"],
		});
		expect(step(asked, next).size).toBe(0);
	});
});

describe("keepPlaces", () => {
	test("a leaving row is where it was, once", () => {
		const kept = keepPlaces(answered, step(asked, answered));
		expect(lists(kept)).toEqual(lists(asked));
	});

	test("a folder it was alone in stays, and one it is alone in waits", () => {
		const before = sidebar({ [QUICK]: ["a"] });
		const after = sidebar({ [RUNNING]: ["a"] });
		expect(lists(keepPlaces(after, step(before, after)))).toEqual({
			"p/✋ quick": ["a"],
		});
	});

	test("it keeps the name its folder sorts by", () => {
		const before = sidebar({ [QUICK]: [["a", "🐛 a ⏳ 2h"]] });
		const after = sidebar({ [RUNNING]: [["a", "🐛 a 🟢 5m"]] });
		const [spot] = rowSpots(keepPlaces(after, step(before, after))).values();
		expect(spot?.workspace.name).toBe("🐛 a ⏳ 2h");
	});

	test("a second row that leaves keeps the place it is shown in", () => {
		const after = sidebar({ [QUICK]: ["a", "c"], [RUNNING]: ["b", "d", "e"] });
		const before = sidebar({
			[QUICK]: ["a", "b", "c"],
			[RUNNING]: ["d", "e"],
		});
		const first = step(before, after);
		const shown = keepPlaces(after, first);
		const both = sidebar({
			[QUICK]: ["a", "c"],
			[REVIEW]: ["d"],
			[RUNNING]: ["b", "e"],
		});
		const second = step(shown, both, { leaving: first, now: 1_000 });
		expect(lists(keepPlaces(both, second))).toEqual(lists(before));
	});

	test("a row under one that left first stays above the next", () => {
		const first = sidebar({ [QUICK]: ["b", "c"], [RUNNING]: ["a"] });
		const both = sidebar({ [QUICK]: ["c"], [RUNNING]: ["a", "b"] });
		const shown = keepPlaces(
			first,
			step(sidebar({ [QUICK]: ["a", "b", "c"] }), first),
		);
		const second = step(shown, both);
		expect([...second.keys()]).toEqual(["a", "b"]);
		const onlyB = new Map([...second].filter(([id]) => id === "b"));
		expect(lists(keepPlaces(both, onlyB))[`p/${QUICK}`]).toEqual(["b", "c"]);
	});

	test("all but what the lists sort by is as it is now", () => {
		const moved = structuredClone(answered);
		for (const child of moved.groups[0]?.children ?? [])
			if (child.type === "section")
				for (const row of child.section.workspaces) row.hostId = "new-host";
		const spot = rowSpots(keepPlaces(moved, step(asked, moved))).get("b");
		expect(spot?.section?.name).toBe(QUICK);
		expect(spot?.workspace.hostId).toBe("new-host");
	});

	test("with nothing leaving, the sidebar is its own", () => {
		expect(keepPlaces(answered, NOT_LEAVING)).toBe(answered);
	});
});

describe("movedRows", () => {
	const moved = (shown: SidebarRows, next: SidebarRows, isClean: boolean) => [
		...movedRows(
			["b"],
			lanePlaces(shown.groups, isClean),
			lanePlaces(next.groups, isClean),
		),
	];

	test("a row that changes folders moves", () => {
		expect(moved(asked, answered, false)).toEqual(["b"]);
	});

	test("with no folder headings, one that keeps its neighbours doesn't", () => {
		const before = sidebar({ [QUICK]: ["a", "b"], [RUNNING]: ["d"] });
		const after = sidebar({ [QUICK]: ["a"], [RUNNING]: ["b", "d"] });
		expect(moved(before, after, true)).toEqual([]);
		expect(moved(asked, answered, true)).toEqual(["b"]);
	});

	test("one that is hidden next moves, and one no list shows doesn't", () => {
		const hidden = sidebar({ [QUICK]: ["a", "c"] });
		expect(moved(asked, hidden, true)).toEqual(["b"]);
		expect(moved(hidden, asked, true)).toEqual([]);
	});
});

describe("withArrivals", () => {
	const rows = (ids: string) => [...ids].map((id) => ({ id }));
	const arrive = (before: string, after: string, leaving: string, limit = 9) =>
		withArrivals(
			rows(before),
			rows(after),
			new Map([...leaving].map((id) => [id, null])),
			(all) => all.slice(0, limit),
		)
			.rows.map(({ id }) => id)
			.join("");

	test("a row the list hid is in its new place at once", () => {
		expect(arrive("abcd", "adbc", "d", 3)).toBe("adbc");
		expect(arrive("abc", "abdc", "d")).toBe("abdc");
	});

	test("a row the list shows waits in its old place", () => {
		expect(arrive("abcd", "dabc", "d")).toBe("abcd");
		expect(arrive("abc", "xcab", "cx")).toBe("xabc");
	});

	test("one that only takes a place another left waits for it", () => {
		expect(arrive("abcd", "bcda", "a", 3)).toBe("abcd");
	});

	test("a full list still shows one that arrives under rows about to go", () => {
		const top = (all: readonly { id: string }[]) => all.slice(0, 2);
		const { rows: all, arrived } = withArrivals(
			rows("abx"),
			rows("xy"),
			new Map([..."aby"].map((id) => [id, null])),
			top,
		);
		expect(showArrivals(all, arrived, top)).toEqual(rows("aby"));
	});
});
