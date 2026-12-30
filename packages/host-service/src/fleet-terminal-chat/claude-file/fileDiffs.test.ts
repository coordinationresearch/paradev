import { describe, expect, test } from "bun:test";
import type { ToolCall } from "@superset/chat/protocol";
import { withFileDiffs } from "./fileDiffs";

const call = (content: ToolCall["content"]): ToolCall => ({
	id: "t1",
	kind: "tool_call",
	startedAtMs: 0,
	title: "Step",
	toolKind: "edit",
	toolName: "Edit",
	status: "completed",
	content,
});
const shell = (command: string) =>
	call([{ type: "terminal", command, output: "ok" }]);
const hunk = (...lines: string[]) => ({ newStart: 1, lines });
const named = {
	type: "diff" as const,
	oldText: "",
	newText: "",
	isExcerpt: true,
};
const diffs = (item: ToolCall) =>
	item.content.filter((part) => part.type === "diff");

describe("withFileDiffs", () => {
	test("a shell command carries the files it changed", () => {
		const files = [
			{
				filePath: "/work/a.py",
				hunks: [hunk(" x", "-old", "+new"), hunk("+more")],
			},
			{ filePath: "/work/b.py", created: true, hunks: [hunk("+one")] },
			{ filePath: "/work/c.py", deleted: true, hunks: [hunk("-gone")] },
			{ filePath: "/work/d.bin", hunks: [] },
		];
		expect(
			diffs(
				withFileDiffs(shell("python3 fix.py"), {
					bashEditDiff: {
						files,
						changedFiles: ["/work/a.py", "/work/e.py", "/work/f.py"],
						createdFiles: ["/work/e.py"],
						deletedFiles: ["/work/g.py"],
					},
				}),
			),
		).toEqual([
			{
				type: "diff",
				path: "/work/a.py",
				oldText: "x\nold\n⋯\n",
				newText: "x\nnew\n⋯\nmore\n",
				isExcerpt: true,
			},
			{ type: "diff", path: "/work/b.py", oldText: null, newText: "one\n" },
			{
				type: "diff",
				path: "/work/c.py",
				oldText: "gone\n",
				newText: "",
				deleted: true,
			},
			// Known by name alone.
			{ ...named, path: "/work/d.bin" },
			{ ...named, path: "/work/e.py", oldText: null },
			{ ...named, path: "/work/f.py" },
			{ ...named, path: "/work/g.py", deleted: true },
		]);
	});

	test("a long replacement keeps both its sides, and no record floods the chat", () => {
		const replaced = (size: number) =>
			diffs(
				withFileDiffs(shell("python3 fix.py"), {
					bashEditDiff: {
						files: [
							{
								filePath: "/work/a",
								hunks: [
									hunk(
										`-${"a".repeat(size)}`,
										`+${"b".repeat(size)}`,
										" after",
									),
								],
							},
						],
					},
				}),
			)[0] as { oldText: string; newText: string };
		expect(replaced(7_000)).toMatchObject({
			oldText: `${"a".repeat(7_000)}\nafter\n`,
			newText: `${"b".repeat(7_000)}\nafter\n`,
		});
		const [exact] = diffs(
			withFileDiffs(shell("make"), {
				bashEditDiff: {
					files: [
						{
							filePath: "/work/a",
							hunks: [hunk(`-${"a".repeat(11_997)}`, " x", "-old", "+new")],
						},
					],
				},
			}),
		);
		expect(JSON.stringify(exact)).not.toMatch(/old\\n|new\\n/);
		const { oldText, newText } = replaced(50_000);
		expect([oldText.length, newText.length]).toEqual([12_000, 12_000]);
		const files = Array.from({ length: 10_000 }, (_, index) => ({
			filePath: `/work/${index}`,
			created: true,
			hunks: [hunk("+x")],
		}));
		const changedFiles = files.map(({ filePath }) => filePath);
		const record = { stdout: "ok", bashEditDiff: { files, changedFiles } };
		const flood = withFileDiffs(shell("make"), record);
		expect(diffs(flood)).toHaveLength(205);
		expect(flood.rawOutput).toEqual({ stdout: "ok" });
	});

	test("leaves out what git brought in, and a record of someone else's changes", () => {
		const files = [{ filePath: "/work/a.py", hunks: [hunk("+x")] }];
		const count = (command: string, more = {}) =>
			diffs(withFileDiffs(shell(command), { bashEditDiff: { files, ...more } }))
				.length;
		expect(count("git -C '/a b' merge main")).toBe(0);
		expect(count("git -c x=y rebase main")).toBe(0);
		expect(count("git --git-dir .git checkout main")).toBe(0);
		expect(count("git restore --source main src")).toBe(0);
		expect(count(`echo "git merge main" >> guide.md`)).toBe(1);
		expect(count("make", { shared: true })).toBe(0);
		expect(count("make", { unavailable: true })).toBe(0);
		expect(count("git log --merges && make")).toBe(1);
	});

	test("an edit in a long file is its hunks, and a short one stays whole", () => {
		const patch = { structuredPatch: [hunk("-old", "+new")] };
		const long = "line\n".repeat(4_000);
		const edit = (oldText: string, newText: string) =>
			call([{ type: "diff", path: "/work/a", oldText, newText }]);
		expect(
			diffs(withFileDiffs(edit(`${long}old`, `${long}new`), patch)),
		).toEqual([
			{
				type: "diff",
				path: "/work/a",
				oldText: "old\n",
				newText: "new\n",
				isExcerpt: true,
			},
		]);
		const short = edit("a\nold", "a\nnew");
		expect(withFileDiffs(short, patch)).toBe(short);
	});

	test("a Write over a file shows what changed, and a new file is new", () => {
		const write = call([
			{ type: "diff", path: "/work/a", oldText: null, newText: "new\n" },
		]);
		expect(
			diffs(
				withFileDiffs(write, {
					type: "update",
					structuredPatch: [hunk("-old", "+new")],
				}),
			),
		).toEqual([
			{
				type: "diff",
				path: "/work/a",
				oldText: "old\n",
				newText: "new\n",
				isExcerpt: true,
			},
		]);
		expect(withFileDiffs(write, { type: "create", structuredPatch: [] })).toBe(
			write,
		);
	});
});
