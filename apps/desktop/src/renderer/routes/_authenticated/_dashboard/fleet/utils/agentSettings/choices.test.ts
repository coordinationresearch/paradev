import { expect, test } from "bun:test";
import { choicesWith, isModel, modelName } from "./choices";

test("names a model as its agent does", () => {
	expect(modelName("claude-opus-5-6")).toBe("Opus 5.6");
	expect(modelName("claude-haiku-5-5-20261001")).toBe("Haiku 5.5");
	expect(modelName("gpt-6.2-sol")).toBe("GPT-6.2 Sol");
});

test("the newest release is the family's row, and an older one gets its own", () => {
	const now = choicesWith("claude", "claude-opus-5-6");
	expect(
		now.filter((choice) => isModel(choice, "claude-opus-5-6")),
	).toHaveLength(1);
	const old = choicesWith("claude", "claude-opus-4-1");
	expect(old).toHaveLength(now.length + 1);
	expect(old[0]).toMatchObject({ name: "Opus 4.1" });
	expect(isModel(old[1] as (typeof old)[number], "claude-opus-4-1")).toBe(
		false,
	);
});

test("every choice has thinking levels", () => {
	for (const agentId of ["claude", "codex"] as const) {
		const choices = choicesWith(agentId, null);
		expect(choices.length).toBeGreaterThan(2);
		for (const { efforts } of choices)
			expect(efforts.length).toBeGreaterThan(2);
	}
});
