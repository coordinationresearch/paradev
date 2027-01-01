import { expect, test } from "bun:test";
import { keyPane, replayFromPane } from "./keyPane";

test("names the pane only while its key replays", () => {
	expect(replayFromPane("site", keyPane)).toBe("site");
	expect(() =>
		replayFromPane("site", () => {
			throw new Error("a handler failed");
		}),
	).toThrow();
	expect(keyPane()).toBeNull();
});
