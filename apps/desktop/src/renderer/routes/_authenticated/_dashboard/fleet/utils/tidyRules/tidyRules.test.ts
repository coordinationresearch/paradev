import { describe, expect, test } from "bun:test";
import { DEFAULT_TIDY_RULES, parseTidyRules } from "./tidyRules";

describe("parseTidyRules", () => {
	test("reads Fleet's file, seconds to milliseconds", () => {
		const rules = parseTidyRules({
			version: 1,
			dead_grace: 120,
			host_settle: 60,
			reread: 30,
			open_window: 2,
			prompt_title: "^me@",
			setup_tab: "Setup",
		});
		expect(rules.deadGraceMs).toBe(120_000);
		expect(rules.hostSettleMs).toBe(60_000);
		expect(rules.rereadMs).toBe(30_000);
		expect(rules.openWindowMs).toBe(2_000);
		expect(rules.promptTitle.test("me@mac:~")).toBe(true);
		expect(rules.setupTab).toBe("Setup");
	});

	test("a missing file, another version or a non-object is the built-in set", () => {
		expect(parseTidyRules(null)).toBe(DEFAULT_TIDY_RULES);
		expect(parseTidyRules("x")).toBe(DEFAULT_TIDY_RULES);
		expect(parseTidyRules({ version: 2, dead_grace: 1 })).toBe(
			DEFAULT_TIDY_RULES,
		);
	});

	test("a bad field keeps its built-in value", () => {
		const rules = parseTidyRules({
			version: 1,
			dead_grace: -1,
			reread: "60",
			prompt_title: "([",
		});
		expect(rules.deadGraceMs).toBe(DEFAULT_TIDY_RULES.deadGraceMs);
		expect(rules.rereadMs).toBe(DEFAULT_TIDY_RULES.rereadMs);
		expect(rules.promptTitle).toBe(DEFAULT_TIDY_RULES.promptTitle);
	});

	test("the built-in prompt pattern is tidy's", () => {
		const { promptTitle } = DEFAULT_TIDY_RULES;
		expect(promptTitle.test("chappy@Mac64:~/Desktop")).toBe(true);
		expect(promptTitle.test("✳ Fix the queue")).toBe(false);
	});
});
