import { expect, test } from "bun:test";
// biome-ignore lint/style/noRestrictedImports: test file needs fs/path for source verification
import { readFileSync } from "node:fs";
// biome-ignore lint/style/noRestrictedImports: test file needs fs/path for source verification
import { join } from "node:path";
import { TRANSLUCENCIES, TRANSLUCENCY_NAMES } from "./translucency";

test("each step but Off has its own look in globals.css", () => {
	const css = readFileSync(
		join(import.meta.dir, "../../../../../../globals.css"),
		"utf8",
	);
	expect(Object.keys(TRANSLUCENCY_NAMES)).toEqual([...TRANSLUCENCIES]);
	for (const step of TRANSLUCENCIES) {
		expect(css.includes(`[data-fleet-glass="${step}"]`)).toBe(step !== "off");
	}
});
