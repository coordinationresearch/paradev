import { expect, test } from "bun:test";
import { claudeModeOn, menuOn, modelOn } from "./screens";

const CLAUDE_LIST = `  Select model
  Your pick is the default for new sessions. For other models, use --model.

    1.  Default (recommended)  Opus 5.6 · For complex work and everyday tasks
    4.  Sonnet 5.6             Most efficient for simpler tasks
  ❯ 5.  Haiku 5.5 ✔            Fastest for quick answers
    ▸   More models

  ◐ Medium effort (default) ←/→ to adjust

  ↑/↓ to navigate · s to use this session only · enter to save · esc to cancel`;
const BOX = `${"─".repeat(20)}\n❯\u00a0\n${"─".repeat(20)}\n  ⏵⏵ auto mode on (shift+tab to cycle)`;

test("reads Claude's list of models", () => {
	expect(menuOn(CLAUDE_LIST)).toMatchObject({
		title: "Select model",
		effort: "medium",
		rows: [
			{ label: "Default", isOn: false },
			{ label: "Sonnet 5.6", isOn: false },
			{ label: "Haiku 5.5", isOn: true },
		],
	});
});

test("a list the agent only printed isn't open", () => {
	expect(menuOn(`${CLAUDE_LIST}\n\n${BOX}`)).toBe(null);
});

test("reads the mode under the box, not in a message", () => {
	expect(claudeModeOn(`  ⏸ plan mode on\n${BOX}`)).toBe("auto");
	expect(claudeModeOn("  Select model")).toBe(null);
});

test("reads the model a new session says it runs", () => {
	expect(modelOn("▝▜█  Opus 5.6 with high effort · Claude Max")).toEqual({
		model: "claude-opus-5-6",
		effort: "high",
	});
	expect(modelOn("  GPT-6.2 Sol xhigh · ~/x")).toEqual({
		model: "gpt-6.2-sol",
		effort: "xhigh",
	});
});
