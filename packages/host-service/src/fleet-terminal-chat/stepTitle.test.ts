import { expect, test } from "bun:test";
import type { ToolCall } from "@superset/chat/protocol";
import { withStepTitle } from "./stepTitle";

const titled = (title: string, more: Partial<ToolCall>) =>
	withStepTitle({
		id: "t1",
		kind: "tool_call",
		startedAtMs: 0,
		title,
		toolKind: "read",
		toolName: "Read",
		status: "completed",
		content: [],
		...more,
	}).title;

test("a step is in the past once it has a result", () => {
	expect(titled("Reading a.py", { status: "running" })).toBe("Reading a.py");
	expect(titled("Reading a.py", {})).toBe("Read a.py");
	expect(titled("Reading a.py", { status: "failed" })).toBe("Read a.py");
	expect(titled("Reading a.py", { status: "canceled" })).toBe("Reading a.py");
});

test("the agent's own words and names stay", () => {
	const bash = { toolName: "Bash", toolKind: "execute" } as const;
	expect(
		titled("Running the tests", {
			...bash,
			rawInput: { command: "make", description: "Running the tests" },
		}),
	).toBe("Running the tests");
	expect(
		titled("Running make", { ...bash, rawInput: { command: "make" } }),
	).toBe("Ran make");
	expect(titled("Reading room", { toolName: "Agent" })).toBe("Reading room");
	expect(titled("mcp__core__read", { toolName: "mcp__core__read" })).toBe(
		"mcp__core__read",
	);
	expect(
		titled("mcp__plugin_docs_api-docs__get_page", {
			toolName: "mcp__plugin_docs_api-docs__get_page",
		}),
	).toBe("Api docs: get page");
});

test("a Write over a file says Edited", () => {
	const content = (oldText: string | null) => [
		{ type: "diff" as const, path: "a", oldText, newText: "b" },
	];
	expect(
		titled("Created a", { toolName: "Write", content: content("a") }),
	).toBe("Edited a");
	expect(
		titled("Creating a", { toolName: "Write", content: content(null) }),
	).toBe("Created a");
});

test("Codex's steps read as Claude's do, however often they are titled", () => {
	const search = { toolName: "webSearch", toolKind: "fetch" } as const;
	const command = {
		toolName: "commandExecution",
		rawInput: { command: "rg z src" },
	};
	expect(titled("Web search: blue paint", search)).toBe(
		"Searched the web for blue paint",
	);
	expect(titled("Searching the web for blue paint", search)).toBe(
		"Searched the web for blue paint",
	);
	expect(titled("Search z in src", { ...command, toolKind: "search" })).toBe(
		"Searched for z in src",
	);
	expect(titled("List src", { ...command, toolKind: "search" })).toBe(
		"Listed files in src",
	);
	expect(titled("List files", { ...command, toolKind: "search" })).toBe(
		"Listed files",
	);
	expect(titled("rg z src", { ...command, toolKind: "execute" })).toBe(
		"rg z src",
	);
});
