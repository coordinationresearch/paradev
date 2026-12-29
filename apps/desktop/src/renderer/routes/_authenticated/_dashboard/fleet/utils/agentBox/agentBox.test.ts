import { describe, expect, test } from "bun:test";
import { agentBox } from "./agentBox";

const LINE = "─".repeat(40);
const claude = (box: string, ...under: string[]) =>
	agentBox("claude", ["❯ An earlier message", "", LINE, box, LINE, ...under]);

describe("agentBox", () => {
	test("reads Claude Code's box, empty or with words in it", () => {
		expect(claude("❯\u00a0", "  ⏵⏵ auto mode on")).toEqual({ text: "" });
		expect(claude("❯\u00a0half a thought")).toEqual({ text: "half a thought" });
	});

	test("finds none while Claude Code shows a menu", () => {
		const menu = [LINE, " Select model", " ❯ 1. Opus", "   2. Sonnet"];
		expect(agentBox("claude", ["❯ /model", ...menu])).toBeNull();
		expect(
			agentBox("claude", ["❯ /config", LINE, " Esc to cancel"]),
		).toBeNull();
	});

	test("reads Codex's box, and finds none in its menus", () => {
		const footer = ["", "  gpt high · Context 24% used"];
		expect(agentBox("codex", ["› Ask Codex", ...footer])).toEqual({
			text: "Ask Codex",
		});
		const menu = ["› 1. Yes, proceed", "  2. No", "  Press enter to confirm"];
		expect(agentBox("codex", ["› Run it", "", ...menu])).toBeNull();
	});
});
