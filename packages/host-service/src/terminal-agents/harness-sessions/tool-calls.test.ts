import { describe, expect, test } from "bun:test";
import { resolveOutcomes } from "./tool-calls";
import type { HarnessRecord } from "./types";

const call = (id: string, command?: string): HarnessRecord => ({
	kind: "call",
	id,
	command,
});
const result = (id: string, output = ""): HarnessRecord => ({
	kind: "result",
	id,
	output,
	failed: false,
});

describe("resolveOutcomes", () => {
	test("reports the command that finished last, not the one that started last", () => {
		const { turns, commandSettled } = resolveOutcomes([
			call("slow", "bun test"),
			call("fast", "ls"),
			result("fast"),
			result("slow", "3 pass"),
		]);
		expect(turns.at(-1)).toEqual({
			kind: "command",
			command: "bun test",
			output: "3 pass",
			failed: false,
		});
		expect(commandSettled).toBe(true);
	});

	test("is unsettled while a newer result has no call", () => {
		const older = [call("1", "ls"), result("1")];
		expect(resolveOutcomes([...older, result("2")]).commandSettled).toBe(false);
		expect(
			resolveOutcomes([call("2"), ...older, result("2")]).commandSettled,
		).toBe(true);
	});
});
