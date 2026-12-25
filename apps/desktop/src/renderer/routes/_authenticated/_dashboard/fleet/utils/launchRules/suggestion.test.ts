import { expect, test } from "bun:test";
import {
	isGuessable,
	suggestedProject,
	sureProject,
	type TabPress,
	takesSuggestion,
} from "./suggestion";

const PLANNER = { id: "planner", name: "Planner" };
const PROJECTS = [PLANNER, { id: "other", name: "Other" }];

test.each([
	"model",
	"prefix",
])("a sure %s pick for another project is offered", (source) => {
	const guess = sureProject({ project: PLANNER, sure: true, source });
	expect(suggestedProject(guess, "other", PROJECTS)).toEqual(PLANNER);
	expect(suggestedProject(guess, null, PROJECTS)).toEqual(PLANNER);
});

test("a pick that isn't sure, a stand-in and a scratch answer name no project", () => {
	for (const guess of [
		{ project: PLANNER, sure: false, source: "model" },
		{ project: PLANNER, sure: true, source: "name" },
		{ project: null, sure: true, source: "model" },
	])
		expect(sureProject(guess)).toBeNull();
});

test("the selected project, or one the picker lacks, is not offered", () => {
	expect(suggestedProject(PLANNER, "planner", PROJECTS)).toBeNull();
	expect(
		suggestedProject({ id: "gone", name: "Gone" }, "other", PROJECTS),
	).toBeNull();
	expect(suggestedProject(null, "other", PROJECTS)).toBeNull();
});

test("a prompt under three words is too short to guess from", () => {
	expect(isGuessable("ring  twice ")).toBe(false);
	expect(isGuessable("ring it\ntwice")).toBe(true);
});

test("Tab takes it only from the prompt, with no menu open and outside a list", () => {
	const tab: TabPress = {
		key: "Tab",
		modified: false,
		composing: false,
		inPrompt: true,
		menuOpen: false,
		inList: false,
	};
	expect(takesSuggestion(tab)).toBe(true);
	for (const other of [
		{ key: "Enter" },
		{ modified: true },
		{ composing: true },
		{ inPrompt: false },
		{ menuOpen: true },
		{ inList: true },
	])
		expect(takesSuggestion({ ...tab, ...other })).toBe(false);
});
