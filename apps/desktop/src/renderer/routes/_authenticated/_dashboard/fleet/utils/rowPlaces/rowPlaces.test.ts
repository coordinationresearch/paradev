import { beforeEach, expect, test } from "bun:test";
import { useRowPlacesStore } from "./rowPlaces";

const state = () => useRowPlacesStore.getState();
beforeEach(() =>
	useRowPlacesStore.setState({
		copies: { priority: [], recent: [], queue: [] },
		lanes: [],
		asking: {
			priority: new Set(),
			recent: new Set(),
			queue: new Set(),
			lanes: new Set(),
		},
		wrote: {},
		openId: null,
		places: [],
	}),
);

test("a place follows its row and keeps the last spot once the row is gone", () => {
	state().setCopies("queue", ["a", "b", "c"]);
	state().enter("queue", "c");
	state().setCopies("queue", ["b", "c", "d"]);
	expect(state().places[0]?.index).toBe(1);
	state().setCopies("queue", ["b", "d"]);
	expect(state().places[0]?.index).toBe(1);
});

const placeIds = () => state().places.map(({ id }) => id);

test("the open session keeps its place until the step's session opens", () => {
	state().enter("queue", "a");
	state().opened("a");
	state().enter("queue", "b");
	expect(placeIds()).toEqual(["b", "a"]);
	state().opened("b");
	expect(placeIds()).toEqual(["b"]);
	state().opened("a");
	expect(placeIds()).toEqual([]);
});

test("a step that fails goes back to the open session's place", () => {
	state().enter("recent", "a");
	state().opened("a");
	state().enter("recent", "b");
	state().failed("b");
	expect(placeIds()).toEqual(["a"]);
});

test("clicks that open nothing leave the open session's place", () => {
	state().enter("queue", "a");
	state().opened("a");
	state().enter("lanes", "b");
	state().enter("lanes", "c");
	expect(placeIds()).toEqual(["c", "a"]);
});

test("a second click before the first one's session opens is kept", () => {
	state().enter("queue", "a");
	state().enter("queue", "b");
	state().opened("a");
	expect(placeIds()).toEqual(["b"]);
});

test("a session opened from outside the sidebar is on its row in Priority", () => {
	state().setCopies("priority", ["a", "b"]);
	state().enter("lanes", "a");
	state().opened("a");
	expect(state().places[0]?.section).toBe("lanes");
	state().opened("b");
	expect(state().places).toEqual([{ section: "priority", id: "b", index: 1 }]);
	state().opened("c");
	expect(placeIds()).toEqual([]);
});

test("a folded section holds no place, and an emptied one does", () => {
	state().setCopies("queue", ["a"]);
	state().enter("queue", "a");
	state().setCopies("queue", []);
	expect(state().places[0]?.index).toBe(0);
	state().setCopies("queue", null);
	expect(placeIds()).toEqual([]);
});

test("a place in the lanes keeps the rows it was last among", () => {
	state().setLanes(["a", "b", "c"]);
	state().enter("lanes", "b");
	state().setLanes(["b", "c"]);
	expect(state().places[0]?.around).toEqual(["b", "c"]);
	state().setLanes(["c"]);
	expect(state().places[0]?.around).toEqual(["b", "c"]);
});

test("a session the user answers keeps its spot while its row sorts down, until it asks again", () => {
	const spot = () => [state().places[0]?.index, state().places[0]?.isAnswered];
	state().setCopies("queue", ["a", "b", "c"], new Set(["a", "b"]));
	state().enter("queue", "a");
	// The sidebar holds its order at first.
	state().setCopies("queue", ["a", "b", "c"], new Set(["b"]));
	expect(spot()).toEqual([0, true]);
	state().setCopies("queue", ["b", "c", "a"], new Set(["b"]));
	expect(spot()).toEqual([0, true]);
	state().setCopies("queue", ["b", "a", "c"], new Set(["a", "b"]));
	expect(spot()).toEqual([1, false]);
});

test("a session that was running when the user came to it is followed", () => {
	state().setCopies("queue", ["a", "b"], new Set(["a"]));
	state().enter("queue", "b");
	state().setCopies("queue", ["b", "a"], new Set());
	expect(state().places[0]).toMatchObject({ index: 0, isAnswered: false });
});

test("a session answered in its project keeps the rows it was among", () => {
	state().setLanes(["a", "b", "c"], new Set(["a"]));
	state().enter("lanes", "a");
	state().setLanes(["b", "c", "a"], new Set());
	expect(state().places[0]?.around).toEqual(["a", "b", "c"]);
});

const recentSpot = () => [
	state().places[0]?.index,
	state().places[0]?.isAnswered,
];
const setRecent = (ids: string[], wrote: Record<string, number> = {}) =>
	state().setCopies("recent", ids, undefined, wrote);

test("a session the user writes to from Recent keeps its spot, and one pushed down is followed", () => {
	setRecent(["a", "b", "c"]);
	state().enter("recent", "b");
	setRecent(["new", "a", "b", "c"]);
	expect(recentSpot()).toEqual([2, false]);
	setRecent(["b", "new", "a", "c"], { b: 1 });
	expect(recentSpot()).toEqual([2, true]);
});

test("a row that dropped off Recent keeps its spot when the user's message brings it back", () => {
	setRecent(["a", "b"]);
	state().enter("recent", "b");
	setRecent(["new", "a"]);
	setRecent(["b", "new"], { b: 1 });
	expect(recentSpot()).toEqual([1, true]);
});

test("a row that comes up Recent as others close is followed, whatever the user wrote before", () => {
	setRecent(["a", "b", "c"]);
	state().enter("recent", "c");
	setRecent(["new", "a", "b"]);
	setRecent(["new", "c"]);
	expect(recentSpot()).toEqual([1, false]);
	setRecent(["new", "c"], { c: 1 });
	setRecent(["c"], { c: 1 });
	expect(recentSpot()).toEqual([0, false]);
});

test("the top row of Recent is followed after the user writes to it", () => {
	setRecent(["a", "b"]);
	state().enter("recent", "a");
	setRecent(["a", "b"], { a: 1 });
	setRecent(["new", "a", "b"], { a: 1 });
	expect(recentSpot()).toEqual([1, false]);
});
