import { beforeEach, describe, expect, test } from "bun:test";
import { EMPTY_SLOTS } from "../assignSlots";
import { pinnedSlots, useGridPinsStore } from "../gridPins";
import type { QueueItem, Stage } from "../queue";
import { nextUp, startInGrid, useGridSlotsStore } from "./gridSlots";

const item = (id: string, stage: Stage = "quick"): QueueItem => ({
	id,
	hostId: "mac",
	reachable: true,
	stage,
	priority: null,
	title: `The ${id}`,
	tag: "",
	level: stage === "quick" ? 1 : 4,
	score: 0,
	since: null,
});

const grid = () => useGridSlotsStore.getState();
const slots = () => grid().slots;

let queue: QueueItem[] = [];
function sync(now: number, more: { isTyping?: boolean } = {}) {
	grid().sync({
		ranked: queue.toSorted((a, b) => a.level - b.level),
		items: new Map(queue.map((one) => [one.id, one])),
		focusedId: slots()[0] ?? null,
		isTyping: false,
		now,
		...more,
	});
}
const turn = (id: string, stage: Stage) => {
	queue = queue.map((one) => (one.id === id ? item(id, stage) : one));
};

beforeEach(() => {
	useGridSlotsStore.setState({
		slots: EMPTY_SLOTS,
		pick: null,
		starting: {},
		away: new Map(),
		left: [],
	});
	useGridPinsStore.setState({ pins: [] });
	queue = ["a", "b", "c", "d", "e", "f"].map((id) => item(id));
	sync(0);
});

describe("the grid", () => {
	test("an answer brings the next one up and fills the last card", () => {
		grid().leave(item("a"), "sent", 0);
		sync(0);
		expect(slots()).toEqual(["b", "c", "d", "e"]);
		expect(grid().left[0]).toMatchObject({ title: "The a", how: "sent" });
	});

	test("an answer that didn't go is the one ⌘Z brings back, with its reason", () => {
		grid().leave(item("a"), "sent", 0);
		grid().leave(item("b"), "sent", 0);
		expect(grid().failed("a", "Its Mac didn't answer")).toBe(true);
		expect(
			grid().left.map(({ workspaceId, how }) => [workspaceId, how]),
		).toEqual([
			["a", "failed"],
			["b", "sent"],
		]);
		expect(grid().left[0]?.reason).toBe("Its Mac didn't answer");
		grid().back(false);
		expect(slots()[0]).toBe("a");
		expect(grid().failed("a", "")).toBe(false);
	});

	test("the one loading behind the big session is the one that comes in", () => {
		const next = () =>
			nextUp(
				slots(),
				pinnedSlots(useGridPinsStore.getState().pins),
				new Map(queue.map((one) => [one.id, one])),
			);
		useGridPinsStore
			.getState()
			.pin(1, { workspaceId: slots()[1] ?? "", view: "" });
		turn("c", "running");
		sync(0);
		const loading = next();
		expect(loading).not.toBe(slots()[1]);
		grid().leave(item("a"), "sent", 0);
		expect(slots()[0]).toBe(loading);
	});

	test("answering a card leaves the big session alone", () => {
		grid().leave(item("c"), "sent", 0);
		sync(0);
		expect(slots()).toEqual(["a", "b", "d", "e"]);
	});

	test("⌘Z puts each one back where it was", () => {
		grid().leave(item("c"), "sent", 0);
		grid().leave(item("a"), "sent", 0);
		sync(0);
		expect(slots()).toEqual(["b", "d", "e", "f"]);
		grid().back(false);
		expect(slots()).toEqual(["a", "b", "d", "e"]);
		grid().back(false);
		expect(slots()).toEqual(["a", "b", "c", "d"]);
		sync(0);
		expect(slots()).toEqual(["a", "b", "c", "d"]);
	});

	test("an answered session comes back once it asks again", () => {
		grid().leave(item("a"), "sent", 0);
		sync(1_000);
		queue = [item("a"), item("b")];
		sync(2_000);
		expect(slots()).toEqual(["b", null, null, null]);
		turn("a", "running");
		sync(3_000);
		turn("a", "quick");
		sync(4_000);
		expect(slots()).toEqual(["b", "a", null, null]);
	});

	test("one that still asks a minute after the user's answer comes back too", () => {
		queue = [item("a"), item("b")];
		grid().leave(item("a"), "sent", 0);
		sync(59_000);
		expect(slots()).not.toContain("a");
		sync(60_000);
		expect(slots()).toContain("a");
	});

	test("an answer typed in the chat brings the next one up", () => {
		turn("a", "running");
		sync(1_000);
		expect(slots()).toEqual(["b", "c", "d", "e"]);
		expect(grid().left[0]).toMatchObject({ workspaceId: "a", how: "typed" });
	});

	test("words the user hasn't sent keep the session there until the user sends them", () => {
		turn("a", "running");
		sync(1_000, { isTyping: true });
		sync(16_000, { isTyping: true });
		sync(31_000, { isTyping: true });
		expect(slots()[0]).toBe("a");
		sync(32_000);
		expect(slots()[0]).toBe("b");
	});

	test("the session stays when the user goes back to it, though it's working", () => {
		grid().leave(item("a"), "sent", 0);
		sync(0);
		grid().back(true);
		turn("a", "running");
		sync(1_000);
		sync(2_000);
		expect(slots()[0]).toBe("a");
		turn("a", "quick");
		sync(3_000);
		turn("a", "running");
		sync(4_000);
		expect(slots()[0]).not.toBe("a");
	});

	test("with nothing else waiting, the user sees the agent start on the user's answer", () => {
		queue = [item("a"), item("b", "running")];
		useGridSlotsStore.setState({ slots: EMPTY_SLOTS });
		sync(0);
		grid().leave(item("a"), "sent", 0);
		turn("a", "running");
		sync(1_000);
		expect(slots()).toEqual(["a", "b", null, null]);
		expect(grid().left).toHaveLength(1);
	});

	test("an urgent one takes a card, never the big spot", () => {
		queue = [{ ...item("urgent"), level: 0 }, ...queue];
		sync(1_000);
		expect(slots()[0]).toBe("a");
		expect(slots()).toContain("urgent");
	});

	test("a card the user opens trades places with the big session", () => {
		grid().bringUp("c");
		sync(0);
		expect(slots()).toEqual(["c", "b", "a", "d"]);
	});

	test("a session from the palette comes in on top", () => {
		grid().bringUp("f");
		sync(0);
		expect(slots()).toEqual(["f", "a", "b", "c"]);
	});

	test("a pin moves with its session and never leaves", () => {
		useGridPinsStore.getState().pin(0, { workspaceId: "a", view: "chat" });
		grid().leave(item("a"), "sent", 0);
		sync(0);
		expect(slots()).toEqual(["b", "c", "d", "a"]);
		expect(pinnedSlots(useGridPinsStore.getState().pins)).toEqual([
			null,
			null,
			null,
			"a",
		]);
		grid().leave(item("a"), "skipped", 0);
		expect(slots()).toEqual(["b", "c", "d", "a"]);
	});

	test("a new session takes the big spot under the ID the host gives it", async () => {
		const done = startInGrid(
			"new",
			Promise.resolve({ ok: true, workspaceId: "real" }),
		);
		expect(slots()).toEqual(["new", "a", "b", "c"]);
		expect(grid().starting).toEqual({ new: "creating" });
		sync(0);
		await done;
		sync(0);
		expect(slots()[0]).toBe("real");
		expect(grid().starting).toEqual({ real: "created" });
	});

	test("one that fails to start gives the big spot back", async () => {
		await startInGrid("new", Promise.resolve({ ok: false }));
		sync(0);
		expect(slots()[0]).toBe("a");
		expect(slots()).not.toContain("new");
		expect(grid().starting).toEqual({});
	});

	test("a skip ends with its question, even one that changed with the grid closed", () => {
		grid().leave(item("a"), "skipped", 10);
		const asks = (since: number) => {
			queue = queue.map((one) => (one.id === "a" ? { ...one, since } : one));
		};
		asks(5);
		sync(20);
		expect(grid().away.has("a")).toBe(true);
		asks(15);
		sync(20);
		expect(grid().away.has("a")).toBe(false);
	});
});
