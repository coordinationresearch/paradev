import { afterAll, beforeAll, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readSavedCopiesOn } from "./saved-copies-config";

let root: string;
let path: string;
beforeAll(() => {
	root = mkdtempSync(join(tmpdir(), "saved-copies-"));
	path = join(root, "saved-copies.json");
});
afterAll(() => rmSync(root, { recursive: true, force: true }));

test("a missing file means on", () => {
	expect(readSavedCopiesOn(join(root, "none.json"))).toBe(true);
});

test("the file turns it off and on", () => {
	writeFileSync(path, '{"enabled": false}');
	expect(readSavedCopiesOn(path)).toBe(false);
	writeFileSync(path, '{"enabled": true}');
	expect(readSavedCopiesOn(path)).toBe(true);
});

test("a file that can't be read says nothing", () => {
	for (const text of ['{"enab', "null", '{"enabled": "no"}']) {
		writeFileSync(path, text);
		expect(readSavedCopiesOn(path)).toBeNull();
	}
});
