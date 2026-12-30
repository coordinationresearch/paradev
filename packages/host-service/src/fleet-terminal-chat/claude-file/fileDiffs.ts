import type { ToolCall, ToolContent } from "@superset/chat/protocol";
import { MAX_FIELD_CHARS } from "../clipEvent";

type Diff = Extract<ToolContent, { type: "diff" }>;

interface Hunk {
	newStart?: number;
	lines?: unknown;
}

interface ShellFile {
	filePath?: unknown;
	created?: boolean;
	deleted?: boolean;
	hunks?: unknown;
}

/** Between two hunks of one file, on both sides, so it draws as an unchanged line. A diff with
 * `isExcerpt` starts at its first hunk, so the chat view shows it without line numbers. */
const GAP = "⋯";
/** What these bring in is somebody else's work, not an edit. The phone's reader has the same rule. */
const GIT_BRINGS =
	/(?<![\w.-])git(?:\s+(?:(?:-[Cc]|--git-dir|--work-tree|--namespace)\s+(?!-)\S+|-\S+))*\s+(?:merge|pull|rebase|checkout|switch|restore|reset|cherry-pick|stash|apply|worktree)(?![\w-])/;
/** Words in quotes aren't a command: `echo "git merge" >> guide.md` is an edit. */
const QUOTED = /"[^"]*"|'[^']*'/g;
const bringsIn = (command: string) =>
	GIT_BRINGS.test(command.replace(QUOTED, "_"));

/** Claude Code records the lines of five at most, and names 200. */
const MAX_SHELL_FILES = 5;
const MAX_NAMED_FILES = 200;

const array = (value: unknown): unknown[] =>
	Array.isArray(value) ? value : [];

/** One side of a diff: whole lines, and the last one cut when it doesn't fit. */
class Side {
	text = "";
	isFull = false;

	add(line: string) {
		if (this.isFull) return;
		const room = MAX_FIELD_CHARS - this.text.length;
		this.isFull = line.length + 1 >= room;
		this.text += `${line}\n`.slice(0, room);
	}
}

/**
 * A file's hunks as the text before and after, or null when there are none.
 * Once a side is full it stops where the next change would begin, so what is
 * shown of a replacement has both its sides.
 */
function sides(hunks: unknown): { oldText: string; newText: string } | null {
	const before = new Side();
	const after = new Side();
	const lines = (array(hunks) as Hunk[]).flatMap((hunk, index) => [
		...(index > 0 ? [` ${GAP}`] : []),
		...array(hunk?.lines).filter(
			(line): line is string => typeof line === "string" && line[0] !== "\\",
		),
	]);
	let wasChange = false;
	for (const line of lines) {
		const isChange = line[0] === "-" || line[0] === "+";
		if ((before.isFull || after.isFull) && !(isChange && wasChange)) break;
		wasChange = isChange;
		if (line[0] !== "+") before.add(line.slice(1));
		if (line[0] !== "-") after.add(line.slice(1));
	}
	return before.text || after.text
		? { oldText: before.text, newText: after.text }
		: null;
}

const names = (value: unknown): string[] =>
	array(value).filter((name): name is string => typeof name === "string");

/** A file known to have changed, with no lines recorded: `isExcerpt` and no text. */
const nameOnly = (
	path: string,
	kind: "added" | "deleted" | "modified",
): Diff => ({
	type: "diff",
	path,
	oldText: kind === "added" ? null : "",
	newText: "",
	isExcerpt: true,
	...(kind === "deleted" ? { deleted: true } : {}),
});

/** The files a shell command changed, as Claude Code recorded them: five with their lines, and the rest by name. */
function shellDiffs(command: string, record: Record<string, unknown>): Diff[] {
	if (record.shared || record.unavailable || bringsIn(command)) return [];
	const files = array(record.files).slice(0, MAX_SHELL_FILES) as ShellFile[];
	const created = new Set(names(record.createdFiles));
	const deleted = new Set(names(record.deletedFiles));
	const withLines = new Set(files.map((file) => file?.filePath));
	const others = [
		...new Set([...names(record.changedFiles), ...created, ...deleted]),
	]
		.filter((path) => !withLines.has(path))
		.slice(0, MAX_NAMED_FILES);
	const diffs = files.flatMap((file): Diff[] => {
		const path = file?.filePath;
		if (typeof path !== "string") return [];
		const text = sides(file.hunks);
		if (file.created) {
			return [
				{ type: "diff", path, oldText: null, newText: text?.newText ?? "" },
			];
		}
		if (file.deleted) {
			return [
				{
					type: "diff",
					path,
					oldText: text?.oldText ?? "",
					newText: "",
					deleted: true,
				},
			];
		}
		return text
			? [{ type: "diff", path, ...text, isExcerpt: true }]
			: [nameOnly(path, "modified")];
	});
	return [
		...diffs,
		...others.map((path) =>
			nameOnly(
				path,
				created.has(path)
					? "added"
					: deleted.has(path)
						? "deleted"
						: "modified",
			),
		),
	];
}

/**
 * The call with the file changes Claude Code recorded beside its result: what a
 * shell command changed, a Write over an existing file, and an edit in a file
 * too long to send whole.
 */
export function withFileDiffs(call: ToolCall, result: unknown): ToolCall {
	if (typeof result !== "object" || result === null) return call;
	const record = result as Record<string, unknown>;
	const [first] = call.content;
	if (first?.type === "terminal") {
		const edits = record.bashEditDiff;
		if (typeof edits !== "object" || edits === null) return call;
		const diffs = shellDiffs(first.command, edits as Record<string, unknown>);
		// The record is in the diffs now, and nothing bounds how many files it has.
		const { bashEditDiff: _, ...rawOutput } = record;
		return { ...call, rawOutput, content: [...call.content, ...diffs] };
	}
	if (first?.type !== "diff") return call;
	const isNewFile = first.oldText === null && record.type !== "update";
	const fits =
		first.oldText !== null &&
		Math.max(first.oldText.length, first.newText.length) <= MAX_FIELD_CHARS;
	if (isNewFile || fits) return call;
	const text = sides(record.structuredPatch);
	if (text)
		return { ...call, content: [{ ...first, ...text, isExcerpt: true }] };
	// Written over with the same words.
	return first.oldText === null
		? { ...call, content: [{ ...first, oldText: first.newText }] }
		: call;
}
