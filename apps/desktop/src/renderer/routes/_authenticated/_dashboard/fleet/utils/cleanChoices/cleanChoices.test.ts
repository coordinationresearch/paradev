import { describe, expect, test } from "bun:test";
import {
	type CleanChoices,
	type CleanStage,
	DEFAULT_CLEAN_CHOICES,
	isWholeProject,
	showsStage,
	toggleAlways,
	toggleProject,
	toggleStage,
	toggleWhole,
} from "./cleanChoices";

const STAGES: CleanStage[] = ["quick", "done", "running", "later", "none"];
const shown = (choices: CleanChoices, projectId: string) =>
	STAGES.filter((stage) => showsStage(choices, projectId, stage));

describe("the stages a project shows", () => {
	test("what waits and Done, until the user presses a count there", () => {
		expect(shown(DEFAULT_CLEAN_CHOICES, "memo")).toEqual(["quick", "done"]);
		const pressed = toggleStage(DEFAULT_CLEAN_CHOICES, "memo", "running");
		expect(shown(pressed, "memo")).toEqual(["quick", "done", "running"]);
		expect(shown(pressed, "core")).toEqual(["quick", "done"]);
		expect(toggleStage(pressed, "memo", "running")).toEqual(
			DEFAULT_CLEAN_CHOICES,
		);
		expect(shown(toggleStage(pressed, "memo", "quick"), "memo")).toEqual([
			"done",
			"running",
		]);
	});

	test("its name shows everything, then what it showed before", () => {
		const pressed = toggleStage(DEFAULT_CLEAN_CHOICES, "memo", "running");
		const whole = toggleProject(pressed, "memo");
		expect(shown(whole, "memo")).toEqual(STAGES);
		expect(shown(whole, "core")).toEqual(["quick", "done"]);
		expect(toggleProject(whole, "memo")).toEqual(pressed);
	});

	test("a count pressed in a whole project folds only that stage", () => {
		for (const whole of [
			toggleProject(DEFAULT_CLEAN_CHOICES, "memo"),
			toggleWhole(DEFAULT_CLEAN_CHOICES),
		]) {
			const folded = toggleStage(whole, "memo", "running");
			expect(isWholeProject(folded, "memo")).toBe(false);
			expect(shown(folded, "memo")).toEqual(["quick", "done", "later", "none"]);
			expect(isWholeProject(folded, "core")).toBe(whole.isWhole);
		}
	});

	test("every project at once, and back to each one's own", () => {
		const pressed = toggleStage(DEFAULT_CLEAN_CHOICES, "memo", "running");
		const whole = toggleWhole(pressed);
		expect(shown(whole, "core")).toEqual(STAGES);
		expect(shown(toggleWhole(whole), "memo")).toEqual(shown(pressed, "memo"));
	});

	test("Always show sets a stage in every project, even one where the user pressed it", () => {
		const folded = toggleStage(DEFAULT_CLEAN_CHOICES, "memo", "done");
		const without = toggleAlways(folded, "done");
		expect(shown(without, "core")).toEqual(["quick"]);
		const again = toggleAlways(without, "done");
		expect(shown(again, "memo")).toEqual(["quick", "done"]);
		expect(shown(toggleAlways(again, "running"), "core")).toContain("running");
	});
});
