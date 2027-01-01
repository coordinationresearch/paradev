import {
	afterEach,
	beforeEach,
	describe,
	expect,
	setSystemTime,
	test,
} from "bun:test";
import { makeWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/testProjectFixtures";
import {
	recentIds,
	recentRows,
	recentTimes,
	useRecentSessionsStore,
} from "./recentSessions";

const row = (id: string, name = id) => ({
	...makeWorkspace({ id, name }),
	projectName: "Memo",
	projectIconUrl: null,
});
const shown = (ids: string[], rows: ReturnType<typeof row>[]) =>
	recentRows(ids, rows).map(({ id }) => id);

describe("recentRows", () => {
	test("lists the last sessions first, whatever the sidebar's order", () => {
		expect(shown(["c", "a", "b"], [row("a"), row("b"), row("c")])).toEqual([
			"c",
			"a",
			"b",
		]);
	});

	test("leaves out a closed session and one Priority has, and fills their places", () => {
		const rows = [
			row("a", "🚨 ✋ 🎄 Cards"),
			...Array.from({ length: 30 }, (_, n) => row(`${n}`)),
		];
		const ids = shown(
			["gone", "a", ...rows.slice(1).map(({ id }) => id)],
			rows,
		);
		expect([ids.length, ids[0], ids[24]]).toEqual([25, "0", "24"]);
	});
});

test("a gone Mac's sessions go last, in order, and none of the 25 drops out for it", () => {
	const rows = Array.from({ length: 30 }, (_, n) => row(`${n}`));
	const got = recentRows(
		rows.map(({ id }) => id),
		rows,
		new Set(["0", "3", "29"]),
	).map(({ id }) => id);
	expect([got.length, got[0], ...got.slice(-3)]).toEqual([
		25,
		"1",
		"24",
		"0",
		"3",
	]);
});

describe("recentTimes", () => {
	const now = Date.parse("2026-01-02T12:00:00Z");
	const made = (id: string, minutes: number) => ({
		id,
		type: "worktree" as const,
		createdAt: new Date(now - minutes * 60_000),
	});
	const order = (
		times: Record<string, number>,
		rows: Parameters<typeof recentTimes>[2],
		began: Record<string, number> = {},
	) => recentIds(recentTimes(times, began, rows, now));

	test("puts a session made lately among the ones the user wrote to, whoever started it", () => {
		const times = { wrote: now - 5 * 60_000, before: now - 60 * 60_000 };
		expect(
			order(times, [made("before", 9000), made("new", 10), made("old", 181)]),
		).toEqual(["wrote", "new", "before"]);
	});

	test("one that moved between Macs counts from when it began", () => {
		const began = { lately: now - 30 * 60_000, days: now - 3 * 86_400_000 };
		expect(
			order({}, [made("lately", 2), made("days", 1), made("new", 10)], began),
		).toEqual(["new", "lately"]);
	});

	test("one that moved between Macs keeps the time the user last wrote to it", () => {
		const times = { moved: now - 3 * 86_400_000, wrote: now - 60_000 };
		expect(order(times, [made("moved", 2), made("wrote", 1)])).toEqual([
			"wrote",
			"moved",
		]);
	});

	test("leaves out a project's own checkout, and a clock ahead counts as now", () => {
		const rows = [
			{ ...made("checkout", 1), type: "local" as const },
			made("ahead", -60),
		];
		expect(recentTimes({}, {}, rows, now)).toEqual({ ahead: now });
	});
});

describe("useRecentSessionsStore", () => {
	beforeEach(() => useRecentSessionsStore.setState({ times: {} }));
	afterEach(() => setSystemTime());
	const { remember, merge } = useRecentSessionsStore.getState();
	const order = () => recentIds(useRecentSessionsStore.getState().times);
	const at = (ms: number, act: () => void) => {
		setSystemTime(ms);
		act();
	};

	test("moves a session the user writes to again back to the front, once", () => {
		for (const [n, id] of ["a", "b", "a"].entries()) {
			at(1000 + n, () => remember(id));
		}
		expect(order()).toEqual(["a", "b"]);
	});

	test("keeps the last 300", () => {
		for (let n = 0; n < 310; n++) at(1000 + n, () => remember(`${n}`));
		expect([order().length, order()[0], order()[299]]).toEqual([
			300,
			"309",
			"10",
		]);
	});

	test("puts in what the user sent from elsewhere, and an older time moves nothing back", () => {
		at(5000, () => remember("here"));
		at(9000, () =>
			merge([
				{ id: "phone", at: 7000 },
				{ id: "old", at: 1000 },
				{ id: "here", at: 500 },
			]),
		);
		expect(order()).toEqual(["phone", "here", "old"]);
	});

	test("when a moved session began isn't a message of the user's", () => {
		const moved = { id: "moved", at: 700, began: true as const };
		at(5000, () => merge([{ id: "phone", at: 4000 }, moved]));
		expect(order()).toEqual(["phone"]);
		expect(useRecentSessionsStore.getState().began).toEqual({ moved: 700 });
		at(6000, () => merge([{ id: "moved", at: 5500 }]));
		expect(order()).toEqual(["moved", "phone"]);
		expect(useRecentSessionsStore.getState().began).toEqual({});
	});

	test("a clock that is ahead can't hold a session at the top", () => {
		at(5000, () => merge([{ id: "ahead", at: 900_000 }]));
		at(6000, () => remember("here"));
		expect(order()).toEqual(["here", "ahead"]);
	});
});
