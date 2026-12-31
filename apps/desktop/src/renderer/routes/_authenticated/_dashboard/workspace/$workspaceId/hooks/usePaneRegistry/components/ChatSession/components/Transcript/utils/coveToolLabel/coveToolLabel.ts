import { mcpServerOf } from "@superset/chat/core";
import type { ToolCall } from "@superset/chat/protocol";

/** Core's tools whose names don't say what they do. */
const ACTIONS: ReadonlyMap<string, string> = new Map([
	["snapshot", "read page"],
	["read", "read text"],
	["tabs", "list tabs"],
	["navigate", "go to page"],
	["press", "press key"],
	["evaluate", "run script"],
	["drive", "run steps"],
	["dialog", "answer dialog"],
	["code", "get code"],
	["signin", "sign in"],
	["handoff", "hand to you"],
	["show", "show you"],
	["done", "finish"],
]);

/**
 * Fleet: a call to Core, the user's browser, reads "Core: read page", not
 * "mcp__core__snapshot". English only, like the tool names it replaces. A tool
 * missing from the list shows its own name.
 */
export function coveToolLabel(item: ToolCall): string | null {
	const server = mcpServerOf(item);
	if (server?.name !== "core") return null;
	return `Core: ${ACTIONS.get(server.tool) ?? server.tool.replaceAll("_", " ")}`;
}
