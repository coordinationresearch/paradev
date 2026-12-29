import { existsSync, readdirSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { claudeProjectDirName } from "@superset/agent-setup/claude-project-links";
import { clipCommand, clipOutput, outputText } from "./command-turn";
import { isFile } from "./is-file";
import type {
	HarnessEnv,
	HarnessRecord,
	HarnessSessionFiles,
	HarnessSessionQuery,
	HarnessSessionStore,
} from "./types";

/** Project directories scanned when looking a session up by id alone. */
const MAX_PROJECT_DIRS_SCANNED = 5000;

function defaultConfigDir(): string {
	return join(homedir(), ".claude");
}

/** Where the launch env tells Claude to keep its sessions. */
function configDir(env: HarnessEnv): string {
	return env?.CLAUDE_CONFIG_DIR?.trim() || defaultConfigDir();
}

function projectDir(root: string, worktreePath: string): string {
	let resolved = worktreePath;
	try {
		resolved = realpathSync(worktreePath);
	} catch {}
	return join(root, "projects", claudeProjectDirName(resolved));
}

function sessionFileName(sessionId: string): string {
	return `${sessionId}.jsonl`;
}

/** Where Claude, launched under `env` in `worktreePath`, reads a session from. */
export function claudeSessionPath(
	env: HarnessEnv,
	worktreePath: string,
	sessionId: string,
): string {
	return join(
		projectDir(configDir(env), worktreePath),
		sessionFileName(sessionId),
	);
}

function layoutPath(root: string, query: HarnessSessionQuery): string | null {
	if (!query.worktreePath) return null;
	const path = join(
		projectDir(root, query.worktreePath),
		sessionFileName(query.sessionId),
	);
	return isFile(path) ? path : null;
}

/**
 * Session ids are UUIDs, so `<id>.jsonl` in any project directory is the
 * session, wherever the agent started and however a future Claude names the
 * directory. `complete` is false when the scan hit its cap, and a miss then
 * proves nothing.
 */
function searchProjects(
	root: string,
	fileName: string,
	maxProjectDirs = MAX_PROJECT_DIRS_SCANNED,
): { path: string | null; complete: boolean } {
	const projectsDir = join(root, "projects");
	let entries: string[];
	try {
		entries = readdirSync(projectsDir);
	} catch {
		return { path: null, complete: false };
	}
	for (const entry of entries.slice(0, maxProjectDirs)) {
		const candidate = join(projectsDir, entry, fileName);
		if (isFile(candidate)) return { path: candidate, complete: true };
	}
	return {
		path: null,
		complete: entries.length <= maxProjectDirs,
	};
}

interface ClaudeBlock {
	type?: string;
	text?: string;
	id?: string;
	name?: string;
	input?: { command?: unknown; file_path?: unknown; notebook_path?: unknown };
	tool_use_id?: string;
	content?: unknown;
	is_error?: boolean | null;
}

interface ClaudeEvent {
	type?: string;
	isMeta?: boolean;
	isCompactSummary?: boolean;
	attachment?: {
		type?: string;
		commandMode?: string;
		prompt?: unknown;
	};
	message?: {
		role?: string;
		content?: string | ClaudeBlock[];
	};
	toolUseResult?: unknown;
}

interface ClaudeToolUseResult {
	/** Set when the command was still running as the result was written. */
	backgroundTaskId?: string;
	bashEditDiff?: { changedFiles?: unknown };
}

/** What Claude records as user text that the user did not type. */
const HARNESS_TEXT_PREFIXES = [
	"<task-notification",
	"<local-command-",
	"<bash-stdout",
	"<system-reminder",
	"[Request interrupted by user",
];

const EDIT_TOOLS = new Set(["Edit", "MultiEdit", "NotebookEdit", "Write"]);

function kindOf(
	event: ClaudeEvent,
	text: string,
): "user" | "assistant" | "summary" | "notice" {
	if (event.type === "assistant") return "assistant";
	if (event.isCompactSummary) return "summary";
	return event.isMeta ||
		HARNESS_TEXT_PREFIXES.some((prefix) => text.startsWith(prefix))
		? "notice"
		: "user";
}

function textOf(event: ClaudeEvent): string | null {
	const content = event.message?.content;
	if (typeof content === "string") return content.trim() || null;
	if (!Array.isArray(content)) return null;
	const parts = content
		.filter((block) => block.type === "text" && block.text)
		.map((block) => (block.text ?? "").trim())
		.filter(Boolean);
	return parts.length > 0 ? parts.join("\n") : null;
}

function toolRecords(
	block: ClaudeBlock,
	toolUseResult: unknown,
): HarnessRecord[] {
	if (block.type === "tool_use" && block.id) {
		const { command, file_path, notebook_path } = block.input ?? {};
		const path = file_path ?? notebook_path;
		return [
			{
				kind: "call",
				id: block.id,
				...(block.name === "Bash" &&
					typeof command === "string" && { command: clipCommand(command) }),
				...(EDIT_TOOLS.has(block.name ?? "") &&
					typeof path === "string" && { path }),
			},
		];
	}
	if (block.type !== "tool_result" || !block.tool_use_id) return [];
	const { backgroundTaskId, bashEditDiff } = (
		toolUseResult && typeof toolUseResult === "object" ? toolUseResult : {}
	) as ClaudeToolUseResult;
	if (backgroundTaskId) return [];
	const changed = bashEditDiff?.changedFiles;
	const edits = (Array.isArray(changed) ? changed : [])
		.filter((path): path is string => typeof path === "string")
		.map((path): HarnessRecord => ({ kind: "edit", path }));
	return [
		...edits,
		{
			kind: "result",
			id: block.tool_use_id,
			output: clipOutput(outputText(block.content)),
			failed: block.is_error === true,
		},
	];
}

function parse(raw: string): HarnessRecord[] {
	const records: HarnessRecord[] = [];
	for (const line of raw.split("\n")) {
		if (!line) continue;
		let event: ClaudeEvent;
		try {
			event = JSON.parse(line) as ClaudeEvent;
		} catch {
			continue; // a partially written final line, or one the tail cut
		}
		// Claude records consumed busy-session prompts as attachments. Queue
		// operations alone can describe input the user later removes.
		if (event.type === "attachment") {
			const attachment = event.attachment;
			if (
				attachment?.type === "queued_command" &&
				attachment.commandMode === "prompt" &&
				typeof attachment.prompt === "string" &&
				attachment.prompt.trim()
			) {
				records.push({ kind: "user", text: attachment.prompt.trim() });
			}
			continue;
		}
		if (event.type !== "user" && event.type !== "assistant") continue;
		const text = textOf(event);
		if (text) records.push({ kind: kindOf(event, text), text });
		const content = event.message?.content;
		if (!Array.isArray(content)) continue;
		for (const block of content) {
			records.push(...toolRecords(block, event.toolUseResult));
		}
	}
	return records;
}

export const claudeSessionFiles: HarnessSessionFiles = {
	/**
	 * The launch env's store first, then the default one: a session started
	 * before the account switched keeps writing where it began.
	 */
	locate(query) {
		const roots = [...new Set([configDir(query.env), defaultConfigDir()])];
		for (const root of roots) {
			const found =
				layoutPath(root, query) ??
				searchProjects(root, sessionFileName(query.sessionId)).path;
			if (found) return found;
		}
		return null;
	},

	parse,
};

/** Only the launch env's store: that is where a relaunch will look. */
export function hasClaudeSession(
	query: HarnessSessionQuery,
	maxProjectDirs?: number,
): boolean | null {
	const root = configDir(query.env);
	if (!existsSync(root)) return null;
	if (layoutPath(root, query)) return true;
	const search = searchProjects(
		root,
		sessionFileName(query.sessionId),
		maxProjectDirs,
	);
	if (search.path) return true;
	// Absence is evidence only when the whole store was searched and the
	// worktree's own project directory is there to have held the file.
	if (!search.complete || !query.worktreePath) return null;
	return existsSync(projectDir(root, query.worktreePath)) ? false : null;
}

export const claudeSessionStore: HarnessSessionStore = {
	hasSession: (query) => hasClaudeSession(query),
};
