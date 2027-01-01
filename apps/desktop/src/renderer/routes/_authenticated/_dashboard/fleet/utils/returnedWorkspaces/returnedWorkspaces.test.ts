import { expect, test } from "bun:test";
import { returnedWorkspaces } from "./returnedWorkspaces";

test("names only the workspaces whose Mac didn't answer before and does now", () => {
	const before = new Map([
		["back", null],
		["still-away", null],
		["never-left", "https://a"],
		["left", "https://a"],
	]);
	const now = new Map([
		["back", "https://a"],
		["still-away", null],
		["never-left", "https://a"],
		["left", null],
		["new", "https://a"],
	]);
	expect(returnedWorkspaces(before, now)).toEqual(["back"]);
});
