import { expect, test } from "bun:test";
import {
	arrowStep,
	isGuessable,
	listedProjects,
	listedRow,
	steppedRow,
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

const LISTED = ["a", "b", "c", "d", "e", "f", "g"].map((id) => ({
	id,
	name: id.toUpperCase(),
}));
const list = (more: Partial<Parameters<typeof listedProjects>[0]> = {}) =>
	listedProjects({
		viewedId: "c",
		selectedId: "c",
		suggestedId: null,
		ranked: LISTED.slice(0, 5),
		projects: LISTED,
		...more,
	})
		.map(({ id }) => id)
		.join("");

test("the list is the project the user opened from, then the launcher's best, five in all", () => {
	expect(list()).toBe("cabde");
	expect(list({ viewedId: null, selectedId: null })).toBe("abcde");
	expect(list({ ranked: LISTED })).toBe("cabde");
});

test("a suggestion or a pick the list lacks takes the last rows and moves no other", () => {
	expect(list({ suggestedId: "b" })).toBe("cabde");
	expect(list({ suggestedId: "g" })).toBe("cabdg");
	expect(list({ selectedId: "f" })).toBe("cabdf");
	expect(list({ selectedId: "f", suggestedId: "g" })).toBe("cabgf");
	// The one picked stays when it was last, so a row is always filled in.
	expect(list({ selectedId: "e", suggestedId: "g" })).toBe("cabge");
	expect(list({ ranked: LISTED.slice(0, 2), selectedId: "f" })).toBe("cabf");
});

test("a project this Mac doesn't have isn't listed", () => {
	const elsewhere = { id: "z", name: "Z" };
	expect(list({ viewedId: "z", ranked: [elsewhere, LISTED[1]] })).toBe("bc");
});

test("⌘1 to ⌘5 pick a row, and no other key does", () => {
	const row = (code: string, held = {}) =>
		listedRow({
			code,
			metaKey: true,
			ctrlKey: false,
			altKey: false,
			shiftKey: false,
			...held,
		});
	expect(["Digit1", "Digit5", "Numpad2"].map((code) => row(code))).toEqual([
		0, 4, 1,
	]);
	expect(["Digit6", "Digit0", "KeyA"].map((code) => row(code))).toEqual([
		null,
		null,
		null,
	]);
	expect(row("Digit1", { metaKey: false })).toBeNull();
	expect(row("Digit1", { shiftKey: true })).toBeNull();
	expect(row("Digit1", { altKey: true })).toBeNull();
});

test("a plain ↑ or ↓ in the prompt steps the pick, around the ends", () => {
	const press = {
		key: "ArrowDown",
		modified: false,
		composing: false,
		inPrompt: true,
		menuOpen: false,
	};
	expect(arrowStep(press)).toBe(1);
	expect(arrowStep({ ...press, key: "ArrowUp" })).toBe(-1);
	expect(arrowStep({ ...press, key: "ArrowLeft" })).toBeNull();
	for (const other of [
		{ modified: true },
		{ composing: true },
		{ inPrompt: false },
		{ menuOpen: true },
	])
		expect(arrowStep({ ...press, ...other })).toBeNull();
	expect([steppedRow(0, 1, 3), steppedRow(2, 1, 3)]).toEqual([1, 0]);
	expect([steppedRow(2, -1, 3), steppedRow(0, -1, 3)]).toEqual([1, 2]);
	expect([steppedRow(-1, 1, 3), steppedRow(-1, -1, 3)]).toEqual([0, 2]);
});
