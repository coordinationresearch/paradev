import { beforeEach, describe, expect, test } from "bun:test";
import { EMPTY_SLOTS } from "../assignSlots";
import { useGridPicksStore } from "../gridPicks";
import { useGridPinsStore } from "../gridPins";
import {
	backToTile,
	placeInGrid,
	swapSlot,
	useGridSwapStore,
} from "./gridSwap";

const FULL = ["a", "b", "c", "d"];

beforeEach(() => {
	useGridPicksStore.setState({ picks: EMPTY_SLOTS, starting: {} });
	useGridPinsStore.setState({ pins: [{ workspaceId: "a", view: "chat" }] });
	useGridSwapStore.setState({
		slot: 0,
		from: "a",
		shown: new Set(FULL),
		canShow: (id) => id !== "cloud",
		opensFull: false,
		placed: null,
	});
});

describe("swapping a tile", () => {
	test("aims at the tile the user was in, then an empty one, then one the user hasn't pinned", () => {
		expect(swapSlot(FULL, "b", EMPTY_SLOTS)).toBe(1);
		expect(swapSlot(["a", null, "c", "d"], "gone", EMPTY_SLOTS)).toBe(1);
		expect(swapSlot(FULL, null, [null, null, null, "d"])).toBe(2);
		expect(swapSlot(FULL, null, FULL)).toBe(3);
	});

	test("a picked session takes the tile, pin and all", () => {
		expect(placeInGrid("e")).toBe(true);
		expect(useGridPicksStore.getState().picks[0]).toBe("e");
		expect(useGridPinsStore.getState().pins[0]).toBeNull();
	});

	test("a session already on screen moves nothing", () => {
		expect(placeInGrid("c")).toBe(true);
		expect(useGridPicksStore.getState().picks).toBe(EMPTY_SLOTS);
		expect(useGridPinsStore.getState().pins[0]?.workspaceId).toBe("a");
		expect(useGridSwapStore.getState().placed).toBe("c");
	});

	test("closing the palette without a pick goes back to the tile", () => {
		backToTile();
		expect(useGridSwapStore.getState().placed).toBe("a");
		useGridSwapStore.setState({ slot: null, placed: null });
		backToTile();
		expect(useGridSwapStore.getState().placed).toBeNull();
	});

	test("opens full size off the grid, on ⌘Return, and when no tile can draw it", () => {
		expect(placeInGrid("cloud")).toBe(false);
		useGridSwapStore.setState({ opensFull: true });
		expect(placeInGrid("e")).toBe(false);
		useGridSwapStore.setState({ opensFull: false, slot: null });
		expect(placeInGrid("e")).toBe(false);
		expect(useGridPicksStore.getState().picks).toBe(EMPTY_SLOTS);
	});
});
