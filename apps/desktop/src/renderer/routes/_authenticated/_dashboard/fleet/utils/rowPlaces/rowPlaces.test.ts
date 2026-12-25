import { beforeEach, expect, test } from "bun:test";
import { useRowPlacesStore } from "./rowPlaces";

const state = () => useRowPlacesStore.getState();
beforeEach(() =>
	useRowPlacesStore.setState({
		copies: { priority: [], recent: [], queue: [] },
		openId: null,
		places: [],
		isStep: false,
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
	state().enter("queue", "b", true);
	expect(placeIds()).toEqual(["b", "a"]);
	state().opened("b");
	expect(placeIds()).toEqual(["b"]);
	state().opened("a");
	expect(placeIds()).toEqual([]);
});

test("a step that fails goes back to the open session's place", () => {
	state().enter("recent", "a");
	state().opened("a");
	state().enter("recent", "b", true);
	state().failed("b");
	expect(placeIds()).toEqual(["a"]);
	expect(state().isStep).toBe(false);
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

test("a folded section holds no place, and an emptied one does", () => {
	state().setCopies("queue", ["a"]);
	state().enter("queue", "a");
	state().setCopies("queue", []);
	expect(state().places[0]?.index).toBe(0);
	state().setCopies("queue", null);
	expect(placeIds()).toEqual([]);
});
