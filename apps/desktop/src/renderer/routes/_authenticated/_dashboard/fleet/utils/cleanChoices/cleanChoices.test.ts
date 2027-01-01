import { describe, expect, test } from "bun:test";
import {
	type CleanChoices,
	type CleanStage,
	DEFAULT_CLEAN_CHOICES,
	isFoldedProject,
	isWholeProject,
	pressProject,
	prioritySwitches,
	showsInPriority,
	showsStage,
	toggleAlways,
	togglePriorityStage,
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

	test("its name closes it, then opens it at the stages it showed before", () => {
		const pressed = toggleStage(DEFAULT_CLEAN_CHOICES, "memo", "running");
		const closed = pressProject(pressed, "memo", true);
		expect(isFoldedProject(closed, "memo")).toBe(true);
		expect(isFoldedProject(closed, "core")).toBe(false);
		expect(pressProject(closed, "memo", true)).toEqual(pressed);
	});

	test("with no row at its stages, its name opens everything, and closes it", () => {
		const whole = pressProject(DEFAULT_CLEAN_CHOICES, "memo", false);
		expect(shown(whole, "memo")).toEqual(STAGES);
		expect(shown(whole, "core")).toEqual(["quick", "done"]);
		expect(pressProject(whole, "memo", false)).toEqual(DEFAULT_CLEAN_CHOICES);
		const closed = pressProject(whole, "memo", true);
		expect(isFoldedProject(closed, "memo")).toBe(true);
		expect(pressProject(closed, "memo", true)).toEqual(DEFAULT_CLEAN_CHOICES);
	});

	test("closing one that showed everything folds the stages with no count too", () => {
		const whole = pressProject(DEFAULT_CLEAN_CHOICES, "memo", false);
		const pressed = toggleStage(whole, "memo", "running");
		const closed = pressProject(pressed, "memo", true);
		expect(shown(pressProject(closed, "memo", true), "memo")).toEqual([
			"quick",
			"done",
		]);
	});

	test("while every project shows everything, one the user closes opens with everything", () => {
		const all = toggleWhole(DEFAULT_CLEAN_CHOICES);
		const closed = pressProject(all, "memo", false);
		expect(isFoldedProject(closed, "memo")).toBe(true);
		expect(pressProject(closed, "memo", false)).toEqual(all);
	});

	test("a count pressed in a closed project opens it with that stage", () => {
		const closed = pressProject(DEFAULT_CLEAN_CHOICES, "memo", true);
		for (const [stage, stages] of [
			["running", ["quick", "done", "running"]],
			["quick", ["quick", "done"]],
		] as const) {
			const opened = toggleStage(closed, "memo", stage);
			expect(isFoldedProject(opened, "memo")).toBe(false);
			expect(shown(opened, "memo")).toEqual([...stages]);
		}
	});

	test("a count pressed in a whole project folds only that stage", () => {
		for (const whole of [
			pressProject(DEFAULT_CLEAN_CHOICES, "memo", false),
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

		const closed = pressProject(pressed, "memo", true);
		const opened = toggleWhole(closed);
		expect(isFoldedProject(opened, "memo")).toBe(false);
		expect(toggleWhole(opened)).toEqual(closed);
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

describe("the stages Priority lists", () => {
	const lists = (choices: CleanChoices, isList: boolean) =>
		(["quick", "done", "running"] as const).filter((stage) =>
			showsInPriority(choices, isList, stage),
		);

	const counted = (["quick", "done", "running"] as const).map((stage) => ({
		stage,
	}));

	test("what waits, and the stages whose count the user pressed", () => {
		expect(lists(DEFAULT_CLEAN_CHOICES, false)).toEqual(["quick"]);
		const pressed = togglePriorityStage(DEFAULT_CLEAN_CHOICES, "running");
		expect(lists(pressed, false)).toEqual(["quick", "running"]);
		expect(shown(pressed, "memo")).toEqual(["quick", "done"]);
		expect([...prioritySwitches(pressed, false, counted)]).toEqual([
			["done", false],
			["running", true],
		]);
		expect(togglePriorityStage(pressed, "running")).toEqual(
			DEFAULT_CLEAN_CHOICES,
		);
	});

	test("One list's stages too, which have no switch there", () => {
		expect(lists(DEFAULT_CLEAN_CHOICES, true)).toEqual(["quick", "done"]);
		expect([...prioritySwitches(DEFAULT_CLEAN_CHOICES, true, counted)]).toEqual(
			[["running", false]],
		);
	});

	test("taking a stage out of Always show folds it there too", () => {
		const pressed = togglePriorityStage(DEFAULT_CLEAN_CHOICES, "running");
		const always = toggleAlways(pressed, "running");
		expect(lists(always, false)).toContain("running");
		expect(lists(toggleAlways(always, "running"), false)).toEqual(["quick"]);
	});
});
