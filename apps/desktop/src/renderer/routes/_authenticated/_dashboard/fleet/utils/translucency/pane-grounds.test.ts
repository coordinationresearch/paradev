import { expect, test } from "bun:test";
// biome-ignore lint/style/noRestrictedImports: test file needs path for source verification
import { join } from "node:path";

const PANES = join(
	import.meta.dir,
	"../../../workspace/$workspaceId/hooks/usePaneRegistry/components",
);

const RENDERER = join(import.meta.dir, "../../../../../..");

/** What fills its pane with a solid ground, and may. */
const SOLID = [
	"ChatPane/components/AcpChatPane/AcpChatPane.tsx",
	"FilePane/registry/views/ImageView/ImageView.tsx",
	"FilePane/registry/views/PdfView/PdfView.tsx",
	"FilePane/registry/views/VideoView/VideoView.tsx",
];

const FILLS =
	/["`](?=[^"`]*\b(?:(?:h|size)-full|inset-0)(?=[\s"`]))[^"`]*\bbg-background(?=[\s"`/])/;

test("a pane's empty, loading and failed states show the glass at Max translucency", async () => {
	const solid: string[] = [];
	for await (const path of new Bun.Glob("**/*.tsx").scan(PANES)) {
		if (/\.(test|stories)\.tsx$/.test(path)) continue;
		if (FILLS.test(await Bun.file(join(PANES, path)).text())) solid.push(path);
	}
	expect(solid.sort()).toEqual(SOLID);
});

test("no stylesheet paints the theme's background over the glass", async () => {
	const solid: string[] = [];
	for await (const path of new Bun.Glob("**/*.css").scan(RENDERER)) {
		const styles = await Bun.file(join(RENDERER, path)).text();
		if (/(?<!-)background(-color)?:\s*var\(--background\)/.test(styles))
			solid.push(path);
	}
	expect(solid).toEqual([]);
});
