import { expect, test } from "bun:test";
// biome-ignore lint/style/noRestrictedImports: test file needs fs/path for source verification
import { readFileSync } from "node:fs";
// biome-ignore lint/style/noRestrictedImports: test file needs fs/path for source verification
import { join } from "node:path";
import { HEADING_HEIGHTS, ROW_HEIGHTS } from "./rowHeights";

const css = readFileSync(
	join(import.meta.dir, "../../../../../../globals.css"),
	"utf8",
);

test.each([
	...ROW_HEIGHTS,
])("the pinned headers stack by %s's height in globals.css", (height) => {
	const start =
		height === "compact"
			? ":root {\n\t--fleet-row:"
			: `[data-fleet-rows="${height}"] {`;
	const block = css.slice(css.indexOf(start)).split("}")[0];
	expect(block).toContain(`--fleet-heading: ${HEADING_HEIGHTS[height]}px;`);
});
