import { describe, expect, test } from "bun:test";
import type { LaneFolder, RowPlace } from "../rowPlaces";
import { pickRowStep } from "../rowStep";
import { stepSpotOf } from "./stepSpot";

const NO_COPIES = { priority: [], recent: [], queue: [] };

const queueSpot = (queue: string[], place: Partial<RowPlace>, openId = "a") =>
	stepSpotOf({
		copies: { ...NO_COPIES, queue },
		lanes: [],
		laneFolders: new Map(),
		openId,
		places: [{ section: "queue", id: "a", index: 1, ...place }],
	});

describe("Queue", () => {
	test("has no spot while the row is where the user opened it", () => {
		expect(queueSpot(["x", "a", "y"], {})).toBeNull();
		expect(queueSpot(["x", "a", "y"], { isAnswered: true })).toBeNull();
	});

	test("a row that sorted down or left leaves its spot over the row that took its place", () => {
		const spot = { section: "queue", id: "y", edge: "top" } as const;
		expect(queueSpot(["x", "y", "a"], { isAnswered: true })).toEqual(spot);
		expect(queueSpot(["x", "y"], {})).toEqual(spot);
	});

	test("a row that was last leaves its spot under the one above", () => {
		expect(queueSpot(["x"], {})).toEqual({
			section: "queue",
			id: "x",
			edge: "bottom",
		});
	});

	test("is gone once the user steps on", () => {
		expect(queueSpot(["x", "y"], {}, "other")).toBeNull();
	});

	test("the last to leave leaves its spot over the next row on screen", () => {
		const spot = (lanes: string[]) =>
			stepSpotOf({
				copies: NO_COPIES,
				lanes,
				laneFolders: new Map(),
				openId: "a",
				places: [{ section: "queue", id: "a", index: 0 }],
			});
		expect(spot(["a", "b"])).toEqual({
			section: "lanes",
			id: "b",
			edge: "top",
		});
		expect(spot(["a"])).toBeNull();
	});

	test("has no spot when the rows under an unmoved last row close", () => {
		expect(queueSpot(["x", "a"], { index: 3, isAnswered: true })).toBeNull();
	});

	test("both steps go on from the line's two sides", () => {
		const orders = [
			["a", "x", "y", "z"],
			["x", "y", "a", "z"],
			["x", "y", "z", "a"],
			["x", "y", "z"],
		];
		for (const queue of orders)
			for (const index of [0, 1, 2]) {
				const from = {
					section: "queue",
					id: "a",
					index,
					isAnswered: true,
				} as const;
				const step = (direction: 1 | -1) =>
					pickRowStep(
						{ ...NO_COPIES, queue },
						[],
						"a",
						from,
						queueSpot(queue, from),
						direction,
						() => true,
					)?.id;
				const others = ["x", "y", "z"];
				expect(step(1)).toBe(others[index]);
				expect(step(-1)).toBe(others.at(index - 1));
			}
	});
});

describe("the lanes", () => {
	const folder = (projectId: string, sectionId: string): LaneFolder => ({
		projectId,
		sectionId,
	});
	const laneFolders = new Map([
		["x", folder("p", "quick")],
		["y", folder("p", "quick")],
		["r", folder("p", "running")],
		["other", folder("q", "quick")],
	]);
	const laneSpot = (
		around: string[],
		lanes: string[],
		isAnswered = true,
		folders = laneFolders,
	) =>
		stepSpotOf({
			copies: NO_COPIES,
			lanes,
			laneFolders: folders,
			openId: "a",
			places: [
				{
					section: "lanes",
					id: "a",
					index: -1,
					around,
					folder: folder("p", "quick"),
					isAnswered,
				},
			],
		});

	test("a row filed in another folder leaves its spot in the old one", () => {
		expect(laneSpot(["x", "a", "y", "r"], ["x", "y", "r", "a"])).toEqual({
			section: "lanes",
			id: "y",
			edge: "top",
		});
		expect(laneSpot(["a", "y"], ["y"], false)).toMatchObject({ id: "y" });
	});

	test("the last of its folder leaves its spot under the row above, not in the next folder", () => {
		const spot = { section: "lanes", id: "y", edge: "bottom" } as const;
		expect(laneSpot(["x", "y", "a", "r"], ["x", "y", "r", "a"])).toEqual(spot);
		expect(laneSpot(["y", "a", "other"], ["y", "other"])).toEqual(spot);
	});

	test("a row that crossed into the next folder, still between the same two, leaves its spot", () => {
		const spot = stepSpotOf({
			copies: NO_COPIES,
			lanes: ["y", "a", "r"],
			laneFolders: new Map([...laneFolders, ["a", folder("p", "running")]]),
			openId: "a",
			places: [
				{
					section: "lanes",
					id: "a",
					index: -1,
					around: ["y", "a", "r"],
					folder: folder("p", "quick"),
					isAnswered: true,
				},
			],
		});
		expect(spot).toEqual({ section: "lanes", id: "y", edge: "bottom" });
	});

	test("has no spot when only another row came beside it", () => {
		const filed = new Map([...laneFolders, ["a", folder("p", "quick")]]);
		for (const lanes of [
			["x", "a", "r", "y"],
			["x", "r", "a", "y"],
		])
			expect(laneSpot(["x", "a", "y"], lanes, true, filed)).toBeNull();
	});

	test("has no spot while the row is beside its old neighbors", () => {
		const filed = new Map([...laneFolders, ["a", folder("p", "quick")]]);
		expect(laneSpot(["x", "a", "y"], ["x", "a", "y"], true, filed)).toBeNull();
		expect(laneSpot(["x", "a"], ["x", "a", "other"], true, filed)).toBeNull();
	});
});
