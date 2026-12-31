import { describe, expect, test } from "bun:test";
import {
	type Priority,
	type QueueRanks,
	type QueueWorkspace,
	rankKey,
	rankWorkspaces,
	readName,
	splitIcons,
} from "./queue";

const NOW = new Date(2026, 11, 14, 13, 46).getTime();

function ws(
	id: string,
	name: string,
	tags?: string[],
	minutesAgo = 10,
): QueueWorkspace {
	const at = NOW - minutesAgo * 60_000;
	return {
		id,
		hostId: "mac",
		name,
		tags,
		updatedAt: new Date(at),
		lastActivityAt: at,
		hostReachable: true,
	};
}
const NO_RANKS: QueueRanks = new Map();
const ids = (list: QueueWorkspace[], ranks = NO_RANKS) =>
	rankWorkspaces(list, NOW, ranks).map((item) => item.id);

describe("splitIcons", () => {
	test.each<[string, Priority | null, string | null, string]>([
		["🚨 🏃 ✈️ Move 🟢 15m", "urgent", "🏃", "✈️ Move 🟢 15m"],
		["👀 🚨 📝 Draft", "urgent", "👀", "📝 Draft"],
		["⭐️ 📝 Draft ⏳ 2h", "high", null, "📝 Draft ⏳ 2h"],
		["🏃 🚦 Delivery", null, "🏃", "🚦 Delivery"],
		["📝 Draft ⏳ 2h", null, null, "📝 Draft ⏳ 2h"],
		["✋ Status check ⏳ 6h", null, null, "✋ Status check ⏳ 6h"],
		["⭐ ✋ Status check ⏳ 6h", "high", null, "✋ Status check ⏳ 6h"],
	])("%s keeps one emoji with its name", (name, priority, stage, rest) => {
		expect(splitIcons(name)).toEqual({ priority, stage, rest });
	});
});

describe("readName", () => {
	test.each([
		["📝 Sample article 🟢 12m · done ~3:30", "📝 Sample article", "🟢 12m · done ~3:30"],
		["📝 Sample article 🟠 4m", "📝 Sample article", "🟠 4m"],
		["📝 Sample article 🔴 8m late", "📝 Sample article", "🔴 8m late"],
		["📝 Sample article 🔴 due now", "📝 Sample article", "🔴 due now"],
		["📝 Sample article 🟢 1h15m", "📝 Sample article", "🟢 1h15m"],
		["📝 Sample article ⏳ 1.5h", "📝 Sample article", "⏳ 1.5h"],
		["📝 Sample article ⚠️ limit", "📝 Sample article", "⚠️ limit"],
		["📝 Sample article 2:10", "📝 Sample article", "2:10"],
		["📝 Sample article", "📝 Sample article", ""],
	])("splits the hook's tag off %s", (name, title, tag) => {
		expect(readName(name)).toMatchObject({ title, tag });
	});

	test("reads the mark and the stage icon before an emoji", () => {
		expect(readName("🚨 👀 📝 Sample article ⏳ 2h")).toEqual({
			priority: "urgent",
			stage: "review",
			title: "📝 Sample article",
			tag: "⏳ 2h",
		});
		expect(readName("⭐️ ✋ 📝 Draft").priority).toBe("high");
		expect(readName("👀 🚨 📝 Draft").priority).toBe("urgent");
	});

	test("leaves a name's own emoji alone", () => {
		expect(readName("🚨 Alarm fix")).toMatchObject({
			priority: null,
			title: "🚨 Alarm fix",
		});
		expect(readName("🚨 東京").priority).toBeNull();
		expect(readName("🔥 Hot path")).toMatchObject({
			stage: null,
			title: "🔥 Hot path",
		});
	});

	test("reads a stage icon before a plain name when the hook's tag ends it", () => {
		expect(readName("✋ Status check ⏳ 6h")).toMatchObject({
			stage: "quick",
			title: "Status check",
			tag: "⏳ 6h",
		});
		expect(readName("🏃 Daily build 🟢 50m · done ~8:00").stage).toBe(
			"running",
		);
		expect(readName("⭐ 🔥 Queue design ⏳ 5m")).toMatchObject({
			priority: "high",
			stage: "grill",
			title: "Queue design",
		});
	});
});

describe("rankWorkspaces", () => {
	test("questions by ease, then peek, overdue, running, scheduled and done", () => {
		expect(
			ids([
				ws("done", "🚢 Shipped", ["✅ done"]),
				ws("run", "🔨 Build 🟢 12m", ["🏃 running"]),
				ws("late", "🔨 Slow build 🔴 8m late", ["🏃 running"]),
				ws("peek", "🎨 Mocks 🟢 5m", ["🔍 peek"]),
				ws("grill", "🧠 Design", ["🔥 grill"]),
				ws("review", "📄 Page", ["👀 review"]),
				ws("quick", "❓ One-liner", ["✋ quick"]),
				ws("later", "🅿️ Parked", ["💤 later"]),
				ws("parked", "🅿️ Parked too", ["💤 parked"]),
				ws("standby", "🚚 Delivery", ["⏸ standby"], 90),
				ws("asleep", "✉️ Letter 🟢 18h", ["🕒 scheduled"]),
				ws("the user's", "🧠 An idea", ["🕒 ideas"]),
				ws("overslept", "🧪 Trial 🔴 9m late", ["🕒 scheduled"], 1),
				ws("plain", "local"),
			]),
		).toEqual([
			"quick",
			"review",
			"grill",
			"peek",
			"late",
			"overslept",
			"run",
			"asleep",
			"standby",
			"done",
		]);
	});

	test("reads the stage folder among other tags, before the name's icon", () => {
		const [item] = rankWorkspaces(
			[ws("a", "🔥 🧠 Pricing", ["📌 pinned", "✋ quick"])],
			NOW,
			NO_RANKS,
		);
		expect(item?.stage).toBe("quick");
	});

	test("sure questions go first, then the score, and one with no rank goes by its stage", () => {
		const rank = (id: string, score: number, green = false) =>
			[rankKey({ id, hostId: "mac" }), { score, green, since: null }] as const;
		expect(
			ids(
				[
					ws("old", "❓ A", ["✋ quick"], 90),
					ws("gate", "📄 B", ["👀 review"]),
					ws("sure", "❓ C", ["✋ quick"], 1),
					ws("run", "🔨 D 🟢 5m", ["🏃 running"]),
				],
				new Map([rank("gate", 6), rank("sure", 1, true), rank("run", 9, true)]),
			),
		).toEqual(["sure", "gate", "old", "run"]);
	});

	test("a marked row that waits on the user goes above everything", () => {
		expect(
			ids([
				ws("quick", "❓ A", ["✋ quick"]),
				ws("high", "⭐ ✅ 🚢 B"),
				ws("urgent", "🚨 🔥 🧠 C"),
				ws("markedRun", "🚨 🏃 🔨 D"),
			]),
		).toEqual(["urgent", "high", "quick", "markedRun"]);
	});

	test("the longest wait goes first on a tie, read from the tag", () => {
		expect(
			ids([
				ws("new", "❓ New ⏳ 5m", ["✋ quick"], 1),
				ws("old", "❓ Old ⏳ 1.5h", ["✋ quick"], 1),
				ws("mid", "❓ Mid", ["✋ quick"], 30),
			]),
		).toEqual(["old", "mid", "new"]);
	});

	test("the newest done goes first", () => {
		expect(
			ids([
				ws("old", "🚢 Old", ["✅ done"], 90),
				ws("new", "🚢 New", ["✅ done"], 5),
			]),
		).toEqual(["new", "old"]);
	});

	test("an older name's clock is overdue 10 minutes after it passes", () => {
		const level = (clock: string) =>
			rankWorkspaces(
				[ws("a", `🔨 Build ${clock}`, ["🏃 running"])],
				NOW,
				NO_RANKS,
			)[0]?.level;
		expect(level("1:30")).toBe(3);
		expect(level("1:40")).toBe(4);
		expect(level("2:30")).toBe(4);
	});

	test("a time that ends a Scheduled session's title never makes it late", () => {
		const level = (name: string) =>
			rankWorkspaces([ws("a", name, ["🕒 scheduled"])], NOW, NO_RANKS)[0]
				?.level;
		expect(level("🔨 Meet at 1:30")).toBe(5);
		expect(level("🔨 Vote 🔴 8m late")).toBe(3);
	});

	test("lists Scheduled by the soonest to wake, then rows with no time", () => {
		expect(
			ids([
				ws("days", "🔨 Trial 🟢 4d", ["🕒 scheduled"], 900),
				ws("none", "🎼 Concert", ["🕒 scheduled"], 950),
				ws("hours", "🔨 Vote 🟢 18h", ["🕒 scheduled"], 500),
				ws("soon", "🔨 Nightly 🟠 10m", ["🕒 scheduled"], 1),
			]),
		).toEqual(["soon", "hours", "days", "none"]);
	});

	test("leaves out archived workspaces", () => {
		expect(
			ids([{ ...ws("a", "❓ A", ["✋ quick"]), archivedAt: NOW }]),
		).toEqual([]);
	});
});
