import { describe, expect, test } from "bun:test";
import { storyWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/fixtures";
import type { DashboardSidebarPinnedWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { showArrivals, withArrivals } from "../leavingRows";
import type { FolderStage } from "../orderSidebar";
import {
	byKind,
	holdKinds,
	type KindRow,
	kindIds,
	kindRows,
	limitKinds,
} from "./queueKinds";

const pin = (id: string, name = id): DashboardSidebarPinnedWorkspace => ({
	...storyWorkspace({ id, projectId: "p", name }),
	projectName: "P",
	projectIconUrl: null,
});
const row = (id: string, kind: KindRow["kind"]): KindRow => ({
	id,
	kind,
	workspace: pin(id),
});
const drawn = (rows: readonly KindRow[]) =>
	[...kindIds(rows)].map(([kind, ids]) => `${kind}: ${ids.join(" ")}`);
const everyRow = (rows: readonly KindRow[]) =>
	limitKinds(rows, () => true, null);

describe("kindRows", () => {
	const stages: Record<string, FolderStage> = {
		r1: "review",
		q1: "quick",
		r2: "review",
		q2: "quick",
		run: "running",
	};
	const rows = Object.keys(stages).map((id) => pin(id));
	const all = [...rows, pin("bare"), pin("marked", "⭐ 📍 marked")];
	const list = (shown: readonly (FolderStage | null)[], openId = "") =>
		drawn(
			kindRows(
				{ all, rows, stageOf: new Map(Object.entries(stages)) },
				(stage) => shown.includes(stage),
				openId,
			),
		);

	test("groups the queue by kind and keeps its order in each", () => {
		expect(list(["quick", "review"])).toEqual([
			"quick: q1 q2",
			"review: r1 r2",
		]);
	});

	test("has the open session whatever its stage, unless Priority has it", () => {
		expect(list(["quick"], "run")).toEqual(["quick: q1 q2", "running: run"]);
		expect(list(["quick"], "bare")).toEqual(["quick: q1 q2", "none: bare"]);
		expect(list(["quick"], "marked")).toEqual(["quick: q1 q2"]);
	});

	test("a session the queue has no place for is under No stage", () => {
		expect(list([null])).toEqual(["none: bare"]);
	});
});

test("a held row keeps its heading, and a new one goes to its place in its own", () => {
	const held = [row("q1", "quick"), row("q2", "quick"), row("r1", "review")];
	const next = [
		row("q2", "quick"),
		row("r1", "review"),
		row("new", "review"),
		row("q1", "review"),
	];
	expect(drawn(holdKinds(held, next))).toEqual([
		"quick: q1 q2",
		"review: r1 new",
	]);
	expect(holdKinds(null, next)).toBe(next);
});

test("each kind has its own first ten and the open session", () => {
	const many = Array.from({ length: 12 }, (_, at) => row(`q${at}`, "quick"));
	const rows = [...many, row("r1", "review")];
	const sizes = (isOpened: boolean, openId: string | null) =>
		byKind(limitKinds(rows, () => isOpened, openId)).map(
			({ rows }) => rows.length,
		);
	expect(sizes(false, null)).toEqual([10, 1]);
	expect(sizes(false, "q11")).toEqual([11, 1]);
	expect(sizes(true, null)).toEqual([12, 1]);
});

describe("while a row waits to move", () => {
	const leaving = new Map([["x", null]]);
	const shown = (
		placed: KindRow[],
		settled: KindRow[],
		inView: typeof everyRow = everyRow,
	) => {
		const { rows, arrived } = withArrivals(placed, settled, leaving, inView);
		return drawn(showArrivals(rows, arrived, everyRow));
	};

	test("it stays under its old heading, and under that one alone", () => {
		expect(
			shown(
				[row("x", "quick"), row("q1", "quick"), row("r1", "review")],
				[row("q1", "quick"), row("x", "review"), row("r1", "review")],
			),
		).toEqual(["quick: x q1", "review: r1"]);
	});

	test("one under a folded heading goes to its new heading at once", () => {
		expect(
			shown(
				[row("x", "quick"), row("q1", "quick"), row("r1", "review")],
				[row("q1", "quick"), row("x", "review"), row("r1", "review")],
				(rows) => rows.filter(({ kind }) => kind !== "quick"),
			),
		).toEqual(["quick: q1", "review: x r1"]);
	});

	test("one from a stage the user doesn't show goes to its new heading at once", () => {
		expect(
			shown(
				[row("q1", "quick"), row("r1", "review")],
				[row("q1", "quick"), row("r1", "review"), row("x", "review")],
			),
		).toEqual(["quick: q1", "review: r1 x"]);
	});
});
