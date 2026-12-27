import { describe, expect, test } from "bun:test";
import { narrowTabTitle, sharedLead } from "./narrowTabTitle";

const shown = (titles: string[]) =>
	titles.map((title, i) =>
		narrowTabTitle(
			title,
			sharedLead(
				title,
				titles.filter((_, j) => j !== i),
			),
		),
	);

describe("a narrow tab's title", () => {
	test("drops the words another tab starts with too", () => {
		expect(
			shown(["Fleet roadmap", "Fleet (release)", "Terminal", "Fleet – notes"]),
		).toEqual(["roadmap", "release", "Terminal", "notes"]);
	});

	test("goes by the nearest title, by whole words", () => {
		expect(
			shown(["Tabs: plan one", "Tabs: plan two", "Tabs: verify", "Tabset"]),
		).toEqual(["one", "two", "verify", "Tabset"]);
	});

	test("keeps a title that would have nothing left", () => {
		expect(shown(["Fleet", "Fleet roadmap", "Terminal", "Terminal"])).toEqual([
			"Fleet",
			"roadmap",
			"Terminal",
			"Terminal",
		]);
		expect(shown(["Fleet –", "Fleet plan"])).toEqual(["Fleet –", "plan"]);
	});
});
