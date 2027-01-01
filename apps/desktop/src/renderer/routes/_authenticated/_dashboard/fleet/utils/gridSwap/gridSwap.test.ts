import { beforeEach, describe, expect, test } from "bun:test";
import { useGridPinsStore } from "../gridPins";
import { useGridSlotsStore } from "../gridSlots";
import { backToGrid, placeInGrid, useGridSwapStore } from "./gridSwap";

const FULL = ["a", "b", "c", "d"];
const slots = () => useGridSlotsStore.getState().slots;

beforeEach(() => {
	useGridSlotsStore.setState({ slots: FULL, pick: null });
	useGridPinsStore.setState({ pins: [] });
	useGridSwapStore.setState({
		isOn: true,
		shown: new Set(FULL),
		canShow: (id) => id !== "cloud",
		opensFull: false,
		placed: null,
	});
});

describe("⌘K on the grid", () => {
	test("a picked session takes the big spot and the others move down", () => {
		expect(placeInGrid("e")).toBe(true);
		expect(slots()).toEqual(["e", "a", "b", "c"]);
		expect(useGridSwapStore.getState().placed).toBe("e");
	});

	test("closing the palette without a pick goes back to the big session", () => {
		backToGrid();
		expect(useGridSwapStore.getState().placed).toBe("a");
		useGridSwapStore.setState({ isOn: false, placed: null });
		backToGrid();
		expect(useGridSwapStore.getState().placed).toBeNull();
	});

	test("opens full size off the grid, on ⌘Return, and when the grid can't draw it", () => {
		expect(placeInGrid("cloud")).toBe(false);
		useGridSwapStore.setState({ opensFull: true });
		expect(placeInGrid("e")).toBe(false);
		useGridSwapStore.setState({ opensFull: false, isOn: false });
		expect(placeInGrid("e")).toBe(false);
		expect(slots()).toEqual(FULL);
	});
});
