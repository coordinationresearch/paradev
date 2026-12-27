import { beforeEach, describe, expect, test } from "bun:test";
import { EMPTY_SLOTS } from "../assignSlots";
import { pinnedSlots, useGridPinsStore } from "../gridPins";
import {
	heldSlots,
	picksLine,
	startInTile,
	useGridPicksStore,
	withPick,
} from "./gridPicks";

const picks = () => useGridPicksStore.getState();
const pinned = () => pinnedSlots(useGridPinsStore.getState().pins);

beforeEach(() => {
	useGridPicksStore.setState({ picks: EMPTY_SLOTS, starting: {} });
	useGridPinsStore.setState({ pins: [] });
});

describe("grid picks", () => {
	test("a session is picked for one tile", () => {
		expect(withPick(["a", null, "b", null], 1, "a")).toEqual([
			null,
			"a",
			"b",
			null,
		]);
	});

	test("a pin wins its tile, and its session isn't held twice", () => {
		expect(heldSlots(["a", null, null, null], ["b", "a", "c", null])).toEqual([
			"a",
			null,
			"c",
			null,
		]);
	});

	test("the footer names the picked tiles", () => {
		expect(picksLine(EMPTY_SLOTS, "⇧⌘X")).toBeNull();
		expect(picksLine([null, "a", null, null], "⇧⌘X")).toBe(
			"Tile 2 stays until ⇧⌘X",
		);
		expect(picksLine(["a", "b", null, "c"], "⇧⌘X")).toBe(
			"Tiles 1, 2 and 4 stay until ⇧⌘X",
		);
	});

	test("a new session takes the tile, under the ID the host gives it", async () => {
		useGridPinsStore.getState().pin(1, { workspaceId: "old", view: "chat" });
		const done = startInTile(
			1,
			"new",
			Promise.resolve({ ok: true, workspaceId: "real" }),
		);
		expect(picks().picks[1]).toBe("new");
		expect(picks().starting).toEqual({ new: "creating" });
		expect(pinned()[1]).toBeNull();
		await done;
		expect(picks().picks[1]).toBe("real");
		expect(picks().starting).toEqual({ real: "created" });
	});

	test("a new session the user has already swapped out isn't kept waiting for", async () => {
		const done = startInTile(
			1,
			"new",
			Promise.resolve({ ok: true, workspaceId: "new" }),
		);
		picks().pick(1, "later");
		await done;
		expect(picks().picks[1]).toBe("later");
		expect(picks().starting).toEqual({});
	});

	test("a session that fails to start gives a pinned tile back", async () => {
		useGridPinsStore.getState().pin(1, { workspaceId: "old", view: "chat" });
		await startInTile(1, "new", Promise.resolve({ ok: false }));
		expect(pinned()[1]).toBe("old");
		expect(picks().picks).toEqual(EMPTY_SLOTS);
		expect(picks().starting).toEqual({});
	});

	test("a failure leaves alone what the user put there since", async () => {
		picks().pick(1, "old");
		const done = startInTile(1, "new", Promise.resolve({ ok: false }));
		picks().pick(1, "later");
		await done;
		expect(picks().picks[1]).toBe("later");
	});
});
