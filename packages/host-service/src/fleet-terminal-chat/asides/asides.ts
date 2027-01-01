// biome-ignore lint/style/noRestrictedImports: only readSessionChat calls this, on a worker thread
import { spawnSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, normalize } from "node:path";
import type { DurableEvent, ToolCall } from "@superset/chat/protocol";

const TEMPORARY = /^(?:\/private)?\/(?:tmp|var\/folders)\//;
/** For git to say which files it ignores. */
const GIT_MS = 1000;

const isFolder = (path: string) =>
	statSync(path, { throwIfNoEntry: false })?.isDirectory() ?? false;

/**
 * The repo a folder is in, or null: for one that's gone, the repo of the nearest
 * one left. The home folder's own says nothing about what's in it.
 */
function repoOf(folder: string, home: string): string | null {
	let nearest = folder;
	while (!isFolder(nearest) && nearest !== dirname(nearest)) {
		nearest = dirname(nearest);
	}
	for (let at = nearest; ; at = dirname(at)) {
		if (existsSync(join(at, ".git"))) return at === home ? null : at;
		if (at === dirname(at)) return null;
	}
}

/**
 * Which of these files aren't work: ones git ignores, such as screenshots, logs
 * and builds, and ones in a temporary folder outside any repo. A shell command's
 * record names every file that appeared while it ran, so copying 200 screenshots
 * looks like 200 edits. The phone's reader has the same rule (`asides` in
 * Fleet's conversation.py). A file is work whenever this can't tell.
 */
export function asides(paths: Iterable<string>, home = homedir()): Set<string> {
	const found = new Set<string>();
	const repos = new Map<string, string | null>();
	const inside = new Map<string, string[]>();
	for (const path of new Set(paths)) {
		const folder = dirname(path);
		let repo = repos.get(folder);
		if (repo === undefined) {
			repo = repoOf(folder, home);
			repos.set(folder, repo);
		}
		if (repo) inside.set(repo, [...(inside.get(repo) ?? []), path]);
		else if (!path.startsWith(`${home}/`) && TEMPORARY.test(path)) {
			found.add(path);
		}
	}
	const until = Date.now() + GIT_MS;
	for (const [repo, those] of inside) {
		const got = spawnSync(
			"git",
			["-C", repo, "check-ignore", "-z", "--stdin"],
			{
				input: those.join("\0"),
				encoding: "utf8",
				timeout: Math.max(1, until - Date.now()),
			},
		);
		if (got.status !== 0) continue;
		for (const path of got.stdout.split("\0")) if (path) found.add(path);
	}
	return found;
}

/** What was asked already. A page is read again every few seconds while its chat is open. */
const known = new Map<string, boolean>();
const MAX_KNOWN = 20_000;

/** The events with `isAside` on each diff of a file that isn't work. */
export function markAsides(
	events: readonly DurableEvent[],
	cwd: string,
): DurableEvent[] {
	const full = (path: string) =>
		normalize(isAbsolute(path) ? path : join(cwd, path));
	const callIn = (event: DurableEvent) =>
		event.type === "item" && event.item.kind === "tool_call"
			? (event.item as ToolCall)
			: null;
	const unasked = events.flatMap((event) =>
		(callIn(event)?.content ?? []).flatMap((content) => {
			if (content.type !== "diff") return [];
			const path = full(content.path);
			return known.has(path) ? [] : [path];
		}),
	);
	if (unasked.length > 0) {
		if (known.size > MAX_KNOWN) known.clear();
		const found = asides(unasked);
		for (const path of unasked) known.set(path, found.has(path));
	}
	return events.map((event) => {
		const call = callIn(event);
		if (!call || event.type !== "item") return event;
		const isAside = (path: string) => known.get(full(path)) === true;
		if (!call.content.some((c) => c.type === "diff" && isAside(c.path))) {
			return event;
		}
		const content = call.content.map((c) =>
			c.type === "diff" && isAside(c.path) ? { ...c, isAside: true } : c,
		);
		return { ...event, item: { ...call, content } };
	});
}
