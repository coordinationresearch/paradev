import { describe, expect, test } from "bun:test";
import { saidLine } from "./saidLine";

describe("saidLine", () => {
	test("splits the opening from the words, clock times included", () => {
		expect(saidLine("Quick: post it? Say yes.")).toEqual({
			stage: "quick",
			opening: "Quick",
			text: "Post it? Say yes.",
		});
		expect(
			saidLine("**Running until 2:10, done ~3:30:** tests, then the land."),
		).toEqual({
			stage: "running",
			opening: "Running until 2:10, done ~3:30",
			text: "Tests, then the land.",
		});
	});

	test("Scheduled has its day, and the older words read as their stage", () => {
		expect(
			saidLine("Scheduled until tomorrow, 5:41 PM ET: checking the letter."),
		).toEqual({
			stage: "scheduled",
			opening: "Scheduled until tomorrow, 5:41 PM ET",
			text: "Checking the letter.",
		});
		expect(saidLine("Standby: nothing waits.").stage).toBe("scheduled");
		expect(saidLine("Parked: the names.").stage).toBe("later");
		expect(saidLine("Later: the names.").stage).toBe("later");
	});

	test("a name that starts small keeps its case", () => {
		expect(saidLine("Review: iPhone build 144.").text).toBe(
			"iPhone build 144.",
		);
	});

	test("a line with no opening keeps all its words", () => {
		expect(saidLine("Donetsk: see [the page](https://x.y) and `main`")).toEqual(
			{ stage: null, opening: "", text: "Donetsk: see the page and main" },
		);
	});
});
