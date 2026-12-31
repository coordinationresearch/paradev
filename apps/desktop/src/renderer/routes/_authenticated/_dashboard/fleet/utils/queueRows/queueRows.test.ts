import { describe, expect, test } from "bun:test";
import { makeWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/testProjectFixtures";
import type { FolderStage } from "../orderSidebar";
import { queueRows, useQueueRanks } from "./queueRows";

const NOW = new Date(2026, 11, 24, 12, 0).getTime();
const row = (id: string, name: string) => ({
	...makeWorkspace({ id, name }),
	hostId: "mac",
	projectName: "Memo",
	projectIconUrl: null,
});
const rank = (id: string, score: number, green = false, hostId = "mac") => ({
	id,
	hostId,
	score,
	green,
	since: null,
});
function order(
	rows: ReturnType<typeof row>[],
	stages: [string, FolderStage][] = [],
	ranks: ReturnType<typeof rank>[] = [],
) {
	useQueueRanks.getState().setRanks(ranks);
	const got = queueRows(
		rows,
		new Map(stages),
		useQueueRanks.getState().ranks,
		NOW,
	);
	return [got.rows.map(({ id }) => id), got.asking.size];
}

describe("queueRows", () => {
	test("gives each row the stage it was ordered by, the folder's before the name's", () => {
		const { stageOf } = queueRows(
			[row("filed", "🌙 A ⏳ 2h"), row("moved", "🏃 🌙 B 🟢 12m")],
			new Map<string, FolderStage>([
				["filed", "grill"],
				["moved", "review"],
			]),
			new Map(),
			NOW,
		);
		expect([stageOf.get("filed"), stageOf.get("moved")]).toEqual([
			"grill",
			"review",
		]);
	});

	test("goes questions, Peek, late runs, Running, then Done, without Later or an unstaged row", () => {
		const rows = [
			row("later", "💤 🌙 A ⏳ 2h"),
			row("done", "✅ 🌙 B ⏳ 2h"),
			row("run", "🏃 🌙 C 🟢 12m"),
			row("late", "🏃 🌙 D 🔴 8m late"),
			row("peek", "🔍 🌙 E 🟢 12m"),
			row("quick", "✋ 🌙 F ⏳ 2h"),
			row("plain", "G"),
		];
		expect(order(rows)).toEqual([["quick", "peek", "late", "run", "done"], 1]);
	});

	test("puts the sure ones first, then the higher score, then the longer wait", () => {
		const rows = [
			row("new", "✋ 🌙 A ⏳ 5m"),
			row("old", "✋ 🌙 B ⏳ 3h"),
			row("big", "🔥 🌙 C ⏳ 5m"),
			row("sure", "👀 🌙 D ⏳ 5m"),
		];
		expect(order(rows)[0]).toEqual(["old", "new", "sure", "big"]);
		const ranks = [
			rank("big", 4.5),
			rank("sure", 2, true),
			// Another Mac's session with the same ID says nothing about this one.
			rank("new", 9, true, "other"),
		];
		expect(order(rows, [], ranks)[0]).toEqual(["sure", "big", "old", "new"]);
	});

	test("puts a gone Mac's sessions last, and still counts their questions", () => {
		const rows = [
			{ ...row("lost", "🔥 🌙 A ⏳ 9h"), hostId: "gone", hostIsOnline: false },
			row("run", "🏃 🌙 B 🟢 12m"),
			row("quick", "✋ 🌙 C ⏳ 2h"),
		];
		const got = queueRows(rows, new Map(), new Map(), NOW, new Set(["gone"]));
		expect(got.rows.map(({ id }) => id)).toEqual(["quick", "run", "lost"]);
		expect(got.asking.size).toBe(2);
	});

	test("goes by the folder over the name's icon, and leaves marked rows to Priority", () => {
		const rows = [
			row("moved", "🏃 🌙 A 🟢 12m"),
			row("urgent", "🚨 ✋ 🌙 B ⏳ 2h"),
			row("filed", "🌙 C"),
		];
		const stages: [string, FolderStage][] = [
			["moved", "later"],
			["filed", "review"],
		];
		expect(order(rows, stages)).toEqual([["filed"], 1]);
	});
});
