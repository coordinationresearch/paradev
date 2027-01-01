import { describe, expect, test } from "bun:test";
import { heldScroll, type Place, planGlides } from "./planGlides";

const ROW = 30;
const place = (
	element: string,
	at: number,
	id: string | null = element,
	section = "lanes",
) => ({
	element,
	id,
	section,
	top: at * ROW,
	height: ROW,
});
const list = (...names: string[]) => names.map((name, at) => place(name, at));
const plan = (
	before: Place<string>[],
	after: Place<string>[],
	more: Partial<Parameters<typeof planGlides<string>>[0]> = {},
) =>
	planGlides({
		before,
		after,
		lagOf: () => 0,
		scrolledBy: 0,
		viewTop: 0,
		viewHeight: 600,
		...more,
	});

describe("planGlides", () => {
	test("starts each row that moved at its old place", () => {
		const { glides, arrivals } = plan(
			list("a", "b", "c", "d"),
			list("d", "a", "b", "c"),
		);
		expect(glides).toEqual([
			{ element: "d", from: 90, isCarried: true },
			{ element: "a", from: -30, isCarried: false },
			{ element: "b", from: -30, isCarried: false },
			{ element: "c", from: -30, isCarried: false },
		]);
		expect(arrivals).toEqual([]);
	});

	test("carries a session from the row it had in another folder", () => {
		const { glides, arrivals } = plan(
			[place("a", 0), place("old", 1, "s"), place("b", 2)],
			[place("new", 0, "s"), place("a", 1), place("b", 2)],
		);
		expect(glides.map(({ element, from }) => [element, from])).toEqual([
			["new", 30],
			["a", -30],
		]);
		expect(arrivals).toEqual([]);
	});

	test("carries a row from its own section's old place, not another section's", () => {
		const { glides } = plan(
			[place("queued", 0, "s", "queue"), place("a", 1), place("old", 4, "s")],
			[place("a", 0), place("new", 2, "s")],
		);
		expect(glides.find(({ element }) => element === "new")?.from).toBe(60);
	});

	test("a second copy of a session that stays is new, not carried", () => {
		const { glides, arrivals } = plan(
			[place("a", 0), place("lane", 1, "s")],
			[place("copy", 0, "s"), place("a", 1), place("lane", 2, "s")],
		);
		expect(arrivals).toEqual(["copy"]);
		expect(glides.map(({ element }) => element)).toEqual(["a", "lane"]);
	});

	test("goes on from where a running glide has a row", () => {
		const { glides } = plan(list("a", "b"), list("b", "a"), {
			lagOf: (element) => (element === "a" ? 12 : 0),
		});
		expect(glides.find(({ element }) => element === "a")?.from).toBe(-18);
	});

	test("leaves a glide alone when the change isn't its row's", () => {
		const { glides, settled } = plan(list("a", "b"), list("a", "b", "c"), {
			lagOf: () => 12,
		});
		expect(glides).toEqual([]);
		expect(settled).toEqual([]);
	});

	test("ends a glide whose row now belongs where it is drawn", () => {
		const { glides, settled } = plan(
			[place("a", 0), place("b", 1)],
			[place("a", 0), place("b", 2)],
			{ lagOf: (element) => (element === "b" ? ROW : 0) },
		);
		expect(glides).toEqual([]);
		expect(settled).toEqual(["b"]);
	});

	test("a row from far away starts just outside the view", () => {
		const far = [...Array(40).keys()].map((at) => `r${at}`);
		const { glides } = plan(list(...far, "z"), list("z", ...far), {
			viewHeight: 300,
		});
		expect(glides.find(({ element }) => element === "z")?.from).toBe(300);
		expect(glides.some(({ element }) => element === "r30")).toBe(false);
	});

	test("another view's list doesn't glide", () => {
		const names = (view: string) =>
			[...Array(12).keys()].map((at) => `${view}${at}`);
		const { glides, arrivals, settled } = plan(
			list(...names("a"), "s"),
			list("s", ...names("b")),
		);
		expect(glides).toEqual([]);
		expect(arrivals).toEqual([]);
		expect(settled).toContain("s");
	});
});

describe("heldScroll", () => {
	const after = (places: Place<string>[]) =>
		new Map(places.map((at) => [at.element, at]));
	const isInView = ({ top }: Place<string>) => top >= 2 * ROW;

	test("follows a change above the view", () => {
		expect(
			heldScroll(
				list("a", "b", "c", "d"),
				after(list("new", "a", "b", "c", "d")),
				isInView,
			),
		).toBe(ROW);
	});

	test("doesn't follow a row that left the view for the top", () => {
		expect(
			heldScroll(
				list("a", "b", "c", "d", "e"),
				after(list("c", "a", "b", "d", "e")),
				isInView,
			),
		).toBe(0);
	});
});
