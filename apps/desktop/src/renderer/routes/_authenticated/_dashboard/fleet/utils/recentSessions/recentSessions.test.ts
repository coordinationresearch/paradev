import { beforeEach, describe, expect, test } from "bun:test";
import { makeWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/testProjectFixtures";
import { recentRows, useRecentSessionsStore } from "./recentSessions";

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
			...["b", "c", "d", "e", "f", "g"].map((id) => row(id)),
		];
		expect(shown(["gone", "a", "b", "c", "d", "e", "f", "g"], rows)).toEqual([
			"b",
			"c",
			"d",
			"e",
			"f",
		]);
	});
});

describe("useRecentSessionsStore", () => {
	beforeEach(() => useRecentSessionsStore.setState({ ids: [] }));

	test("moves a session the user returns to back to the front, once", () => {
		const { remember } = useRecentSessionsStore.getState();
		for (const id of ["a", "b", "a"]) remember(id);
		expect(useRecentSessionsStore.getState().ids).toEqual(["a", "b"]);
	});

	test("keeps the last 40", () => {
		const { remember } = useRecentSessionsStore.getState();
		for (let n = 0; n < 50; n++) remember(`${n}`);
		const { ids } = useRecentSessionsStore.getState();
		expect([ids.length, ids[0], ids[39]]).toEqual([40, "49", "10"]);
	});
});
