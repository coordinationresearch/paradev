import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { toCommandTurn } from "./command-turn";
import type {
	HarnessEnv,
	HarnessSessionFiles,
	HarnessSessionQuery,
	HarnessSessionStore,
	HarnessTurn,
} from "./types";

/** Directories walked before giving up; bounds a dialog's filesystem cost. */
const MAX_DIRS_VISITED = 2000;

/**
 * Setup Codex sends as user messages: the rendered AGENTS.md, the sandbox
 * and cwd, suggested plugins, and skill bodies. None of it is the user
 * speaking, and each can outweigh the conversation.
 */
const INJECTED_USER_PREFIXES = [
	"# AGENTS.md instructions",
	"<environment_context>",
	"<recommended_plugins>",
	"<skill>",
	"<user_instructions>",
];

/** What Codex sends in the user's place about what happened around it. */
const NOTICE_PREFIXES = ["<hook_prompt", "<user_action"];

function defaultCodexHome(): string {
	return join(homedir(), ".codex");
}

/**
 * Fleet: where a session's files can be. A launch that names another home than
 * the default one relaunches there. Otherwise Fleet's `codex` wrapper picks
 * between the default home and its siblings (`~/.codex-review`), and resumes
 * an id in the one that holds it.
 */
function codexHomes(env: HarnessEnv): { named: string | null; all: string[] } {
	const launch = env?.CODEX_HOME?.trim() || defaultCodexHome();
	const named = launch === defaultCodexHome() ? null : launch;
	const siblings: string[] = [];
	try {
		for (const { name } of readdirSync(homedir(), { withFileTypes: true })) {
			if (!name.startsWith(".codex-")) continue;
			if (existsSync(join(homedir(), name, "sessions"))) {
				siblings.push(join(homedir(), name));
			}
		}
	} catch {
		// The default home still answers.
	}
	const all = [defaultCodexHome(), ...siblings.sort()];
	return { named, all: [...new Set(named ? [named, ...all] : all)] };
}

/**
 * Codex names rollouts `rollout-<timestamp>-<session id>.jsonl` in
 * `sessions/YYYY/MM/DD/`. Reverting a thread writes a new rollout for the same
 * id with `_<rollout id>` appended, so a thread can own several files; the
 * newest wins, and newest dates are walked first. `complete` is false when
 * the walk hit its cap or the store is missing, and a miss then proves
 * nothing. Compressed rollouts count as the session but cannot be read.
 */
function findRollout(
	home: string,
	sessionId: string,
	{
		compressed,
		maxDirs = MAX_DIRS_VISITED,
	}: { compressed: boolean; maxDirs?: number },
): { path: string | null; complete: boolean } {
	const root = join(home, "sessions");
	if (!existsSync(root)) return { path: null, complete: false };
	const names = new RegExp(
		`-${sessionId}(?:_[\\w-]+)?\\.jsonl${compressed ? "(?:\\.zst)?" : ""}$`,
	);
	const stack = [root];
	let visited = 0;
	while (stack.length > 0) {
		if (visited++ >= maxDirs) return { path: null, complete: false };
		const dir = stack.pop() as string;
		const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
			b.name.localeCompare(a.name),
		);
		const newest = entries.find(
			(entry) => !entry.isDirectory() && names.test(entry.name),
		);
		if (newest) return { path: join(dir, newest.name), complete: true };
		for (let i = entries.length - 1; i >= 0; i--) {
			const entry = entries[i];
			if (entry?.isDirectory()) stack.push(join(dir, entry.name));
		}
	}
	return { path: null, complete: true };
}

interface CodexItem {
	type?: string;
	role?: string;
	content?: Array<{ type?: string; text?: string }>;
}

/** Codex's own record of a command or a patch it finished. */
interface CodexFinishedItem {
	type?: string;
	status?: string;
	command?: unknown;
	aggregated_output?: unknown;
	exit_code?: number | null;
	changes?: unknown;
}

function textOf(item: CodexItem): string {
	if (!Array.isArray(item.content)) return "";
	return item.content
		.map((block) =>
			(block.type === "input_text" || block.type === "output_text") &&
			typeof block.text === "string"
				? block.text.trim()
				: "",
		)
		.filter(Boolean)
		.join("\n");
}

/** The script of `["/bin/zsh", "-lc", "<script>"]`, or the arguments joined. */
function commandText(command: unknown): string {
	if (typeof command === "string") return command;
	if (!Array.isArray(command)) return "";
	return /^-l?c$/.test(String(command[1]))
		? String(command[command.length - 1])
		: command.join(" ");
}

function outcomeTurns(item: CodexFinishedItem | undefined): HarnessTurn[] {
	if (item?.type === "CommandExecution") {
		const output = item.aggregated_output;
		return [
			toCommandTurn(
				commandText(item.command),
				typeof output === "string" ? output : "",
				item.status === "failed" || Boolean(item.exit_code),
			),
		];
	}
	if (item?.type === "FileChange" && item.status === "completed") {
		return Object.keys(item.changes ?? {}).map((path) => ({
			kind: "edit",
			path,
		}));
	}
	return [];
}

function parse(raw: string): HarnessTurn[] {
	const turns: HarnessTurn[] = [];
	for (const line of raw.split("\n")) {
		if (!line) continue;
		let record: {
			type?: string;
			payload?: CodexItem & { item?: CodexFinishedItem };
		} & CodexItem;
		try {
			record = JSON.parse(line);
		} catch {
			continue; // a partially written final line, or one the tail cut
		}
		if (record.type === "event_msg") {
			if (record.payload?.type === "item_completed") {
				turns.push(...outcomeTurns(record.payload.item));
			}
			continue;
		}
		// Current rollouts wrap items in `response_item`; older ones wrote
		// them bare.
		const item = record.type === "response_item" ? record.payload : record;
		if (item?.type !== "message") continue;
		if (item.role !== "user" && item.role !== "assistant") continue;
		const text = textOf(item);
		if (!text) continue;
		const startsWithAny = (prefixes: string[]) =>
			item.role === "user" &&
			prefixes.some((prefix) => text.startsWith(prefix));
		if (startsWithAny(INJECTED_USER_PREFIXES)) continue;
		turns.push({
			kind: startsWithAny(NOTICE_PREFIXES) ? "notice" : item.role,
			text,
		});
	}
	return turns;
}

export const codexSessionFiles: HarnessSessionFiles = {
	/**
	 * The launch env's `CODEX_HOME` first, then the default one and its
	 * siblings: a session started before the account switched keeps writing
	 * where it began.
	 */
	locate({ sessionId, env }) {
		for (const home of codexHomes(env).all) {
			const found = findRollout(home, sessionId, { compressed: false }).path;
			if (found) return found;
		}
		return null;
	},

	parse,
};

/** Only the homes a relaunch will look in: the one it names, or them all. */
export function hasCodexSession(
	{ sessionId, env }: HarnessSessionQuery,
	maxDirs?: number,
): boolean | null {
	const { named, all } = codexHomes(env);
	let complete = true;
	for (const home of named ? [named] : all) {
		const search = findRollout(home, sessionId, { compressed: true, maxDirs });
		if (search.path) return true;
		complete &&= search.complete;
	}
	return complete ? false : null;
}

export const codexSessionStore: HarnessSessionStore = {
	hasSession: (query) => hasCodexSession(query),
};
