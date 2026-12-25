import { describe, expect, test } from "bun:test";
import { OPENED_FOLDERS_CAP, toggleOpened } from "./openedFolders";

describe("toggleOpened", () => {
	test("opens a folder, and shuts it again", () => {
		const opened = toggleOpened([], "a");
		expect(opened).toEqual(["a"]);
		expect(toggleOpened(toggleOpened(opened, "b"), "a")).toEqual(["b"]);
	});

	test("keeps the most recently opened folders", () => {
		let ids: string[] = [];
		for (let i = 0; i <= OPENED_FOLDERS_CAP; i++)
			ids = toggleOpened(ids, `f${i}`);
		expect(ids).toHaveLength(OPENED_FOLDERS_CAP);
		expect(ids[0]).toBe("f1");
		expect(ids.at(-1)).toBe(`f${OPENED_FOLDERS_CAP}`);
	});
});
