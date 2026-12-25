import { describe, expect, test } from "bun:test";
import { getAgentModelSupport } from "@superset/shared/agent-models";
import { modelPicks } from "./modelCommands";

const agent = (id: string, presetId: string, ids?: string[]) => ({
	id,
	presetId,
	models:
		ids?.map((model) => ({ id: model, label: model })) ??
		getAgentModelSupport(presetId)?.models ??
		[],
});
const AGENTS = [agent("a-claude", "claude"), agent("a-codex", "codex")];

const models = (agents = AGENTS) =>
	modelPicks(agents, "a-claude").filter((pick) => !pick.effort);

describe("modelPicks", () => {
	test("lists Claude's aliases, then the newest Codex release of each name", () => {
		expect(models().map((pick) => [pick.title, pick.modelId])).toEqual([
			["Fable", "fable"],
			["Opus", "opus"],
			["Sonnet", "sonnet"],
			["Haiku", "haiku"],
			["Astra", "gpt-6.3-astra"],
			["Sol", "gpt-6.2-sol"],
			["Terra", "gpt-6.1-terra"],
			["Luna", "gpt-6-luna"],
		]);
	});

	test("compares versions as numbers and skips a name the agent doesn't list", () => {
		const codex = agent("a-codex", "codex", [
			"gpt-6.9-astra",
			"gpt-6.10-astra",
			"gpt-6.11-astra-fast",
			"gpt-6-luna",
		]);
		expect(models([codex]).map((pick) => pick.modelId)).toEqual([
			"gpt-6.10-astra",
			"gpt-6-luna",
		]);
	});

	test("follows each model with its efforts", () => {
		expect(
			modelPicks(AGENTS, "a-claude")
				.filter((pick) => pick.modelId === "sonnet")
				.map((pick) => [pick.title, pick.effort]),
		).toEqual([
			["Sonnet", undefined],
			["Sonnet Low", "low"],
			["Sonnet Medium", "medium"],
			["Sonnet High", "high"],
			["Sonnet xHigh", "xhigh"],
			["Sonnet Max", "max"],
		]);
	});

	test("keeps the selected agent when two run Claude, and lists none without one", () => {
		const two = [agent("first", "claude"), agent("second", "claude")];
		expect(modelPicks(two, "second")[0]?.agentId).toBe("second");
		expect(modelPicks([agent("g", "gemini")], "g")).toEqual([]);
	});
});
