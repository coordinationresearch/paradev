import { describe, expect, test } from "bun:test";
import { parsePriorityResult, priorityCommand } from "./set-priority";

const request = {
	workspaceId: "ab-12",
	hostId: "host",
	level: "urgent",
} as const;

describe("priorityCommand", () => {
	test("runs the hook here, or over ssh on another Mac", () => {
		const [here, hereArgs] = priorityCommand(request, null);
		expect(here).toBe("/usr/bin/python3");
		expect(hereArgs.slice(1)).toEqual([
			"priority",
			"urgent",
			"--workspace",
			"ab-12",
			"--json",
		]);
		const [there, thereArgs] = priorityCommand(request, "studio");
		expect(there).toBe("/usr/bin/ssh");
		expect(thereArgs.slice(-2)).toEqual([
			"studio",
			"/usr/bin/python3 .claude/hooks/session-stage.py priority urgent --workspace ab-12 --json",
		]);
	});

	test("refuses an id the remote shell would read as more than a word", () => {
		expect(() =>
			priorityCommand({ ...request, workspaceId: "a; rm x" }, "studio"),
		).toThrow();
	});
});

describe("parsePriorityResult", () => {
	test("takes the name and folder the hook wrote", () => {
		const output =
			'{"ws": "ab-12", "priority": "urgent", "name": "🚨 👀 🐦 Post", "tags": "📌 Pinned"}\n';
		expect(parsePriorityResult(output, request)).toEqual({
			name: "🚨 👀 🐦 Post",
			tags: ["📌 Pinned"],
		});
	});

	test("silence, or another level, is a failure", () => {
		expect(() => parsePriorityResult("", request)).toThrow();
		expect(() =>
			parsePriorityResult(
				'{"ws": "ab-12", "priority": null, "name": "Post", "tags": ""}',
				request,
			),
		).toThrow();
	});
});
