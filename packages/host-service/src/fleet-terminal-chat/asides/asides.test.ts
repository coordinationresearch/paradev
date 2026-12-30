import { afterAll, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
	mkdirSync,
	mkdtempSync,
	realpathSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DurableEvent } from "@superset/chat/protocol";
import { asides, markAsides } from "./asides";

const folder = realpathSync(mkdtempSync(join(tmpdir(), "asides-")));
const repo = join(folder, "repo");
mkdirSync(join(repo, ".pages"), { recursive: true });
spawnSync("git", ["init", "-q", repo]);
writeFileSync(join(repo, ".gitignore"), ".pages/\n*.log\n");
afterAll(() => rmSync(folder, { recursive: true, force: true }));

const work = join(repo, "a.ts");
const picture = join(repo, ".pages", "1 \u202fPM.png");

test("a file git ignores, or a scratch file, isn't work", () => {
	const log = join(repo, "x.log");
	const scratch = "/private/tmp/nowhere/x.ts";
	expect([...asides([work, picture, log, scratch])].sort()).toEqual(
		[picture, log, scratch].sort(),
	);
});

test("a file is work when its whole folder was deleted from a repo", () => {
	expect(asides([join(repo, "gone", "deep", "a.ts")]).size).toBe(0);
});

test("a file it can't tell about is work", () => {
	expect(asides(["/work/app/a.ts"]).size).toBe(0);
	expect(asides([picture], repo).size).toBe(0);
});

test("only the diffs of those files are marked", () => {
	const event = {
		type: "item",
		item: {
			id: "1",
			kind: "tool_call",
			content: [
				{ type: "terminal", command: "rsync", output: "" },
				...["a.ts", picture].map((path) => ({
					type: "diff",
					path,
					oldText: null,
					newText: "",
				})),
			],
		},
	} as unknown as DurableEvent;
	const [marked] = markAsides([event], repo);
	const content = (marked as { item: { content: { isAside?: boolean }[] } })
		.item.content;
	expect(content.map(({ isAside }) => isAside)).toEqual([
		undefined,
		undefined,
		true,
	]);
	const other = { type: "turn" } as unknown as DurableEvent;
	expect(markAsides([other], repo)).toEqual([other]);
});
