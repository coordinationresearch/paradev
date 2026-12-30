import { mcpServerOf } from "@superset/chat/core";
import type { ToolCall } from "@superset/chat/protocol";

/** [as Codex's items say it, while it runs, once it's over] */
const VERBS = [
	["Read", "Reading", "Read"],
	["Edit", "Editing", "Edited"],
	["Create", "Creating", "Created"],
	["Delete", "Deleting", "Deleted"],
	["Move", "Moving", "Moved"],
	["View", "Viewing", "Viewed"],
	["Search", "Searching", "Searched"],
	["List", "Listing", "Listed"],
	["Find", "Finding", "Found"],
	["Fetch", "Fetching", "Fetched"],
	["Run", "Running", "Ran"],
] as const;

const CLAUDE_TOOLS = new Set([
	"Read",
	"Edit",
	"MultiEdit",
	"Write",
	"NotebookEdit",
	"Glob",
	"Grep",
	"ToolSearch",
	"WebFetch",
	"WebSearch",
]);
const CODEX_TOOLS = new Set(["fileChange", "imageView", "webSearch"]);
/** The chat view has names of its own for these. */
const NAMED_SERVERS = /^core$|paradev|superset/;

const input = (call: ToolCall) =>
	(call.rawInput ?? {}) as Record<string, unknown>;

/** Whether the title is the reader's own wording, not the agent's or a command. */
function isWorded(call: ToolCall): boolean {
	const { toolName = "", title } = call;
	if (toolName === "Bash") return !input(call).description;
	if (toolName === "commandExecution") {
		return call.toolKind !== "execute" && title !== input(call).command;
	}
	return CLAUDE_TOOLS.has(toolName) || CODEX_TOOLS.has(toolName);
}

/** Codex's short forms, as Claude's say the same thing. */
function spelledOut(call: ToolCall): string {
	const { title, toolName } = call;
	if (toolName === "webSearch") {
		const query = /^Web search:\s*([\s\S]*)$/.exec(title)?.[1];
		if (query === undefined) return title;
		return query ? `Search the web for ${query}` : "Search the web";
	}
	if (toolName === "commandExecution") {
		return title
			.replace(/^Search (?!in )/, "Search for ")
			.replace(/^List (?!files$)/, "List files in ");
	}
	const [first] = call.content;
	const isOverwrite =
		toolName === "Write" && first?.type === "diff" && first.oldText !== null;
	return isOverwrite ? title.replace(/^Creat(ing|ed)/, "Editing") : title;
}

function serverTitle(name: string, tool: string): string {
	const server = name
		.replace(/^plugin_.*_(?=[^_]+$)/, "")
		.replace(/[-_]+/g, " ");
	return `${server.charAt(0).toUpperCase()}${server.slice(1)}: ${tool.replaceAll("_", " ")}`;
}

/**
 * A step in the words the phone's Session screen uses too: "-ing" until it has
 * a result, then the past. The agent's own words stay as it wrote them.
 */
export function withStepTitle(call: ToolCall): ToolCall {
	const server = mcpServerOf(call);
	if (server) {
		return NAMED_SERVERS.test(server.name)
			? call
			: { ...call, title: serverTitle(server.name, server.tool) };
	}
	if (!isWorded(call)) return call;
	const isOver = call.status === "completed" || call.status === "failed";
	const title = spelledOut(call);
	const [word = ""] = title.split(" ", 1);
	const verb = VERBS.find((forms) =>
		(forms as readonly string[]).includes(word),
	);
	return verb
		? { ...call, title: verb[isOver ? 2 : 1] + title.slice(word.length) }
		: call;
}
