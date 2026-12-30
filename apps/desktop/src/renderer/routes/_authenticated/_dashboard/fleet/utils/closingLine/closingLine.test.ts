import { describe, expect, test } from "bun:test";
import { closingLine } from "./closingLine";

describe("closingLine", () => {
	test("splits the last line from the reply and keeps its Markdown", () => {
		expect(
			closingLine("It works.\n\nReview: the page **Dark** and `a.ts`.\n"),
		).toEqual({
			stage: "review",
			until: "",
			words: "The page **Dark** and `a.ts`.",
			above: "It works.",
		});
	});

	test("keeps the times of a running reply", () => {
		expect(
			closingLine("Running until 2:10, done ~3:30: the last tests."),
		).toEqual({
			stage: "running",
			until: "until 2:10, done ~3:30",
			words: "The last tests.",
			above: "",
		});
	});

	test("reads a stage in bold", () => {
		expect(closingLine("**Quick:** say yes.")?.words).toBe("Say yes.");
		expect(closingLine("**Quick: say yes.**")?.words).toBe("Say yes.");
		expect(closingLine("**Quick**: say yes.")?.words).toBe("Say yes.");
	});

	test("leaves a reply that ends another way", () => {
		expect(closingLine("Done. A build takes 50 seconds.")).toBeNull();
		expect(closingLine("Review: the page.\n\nOne more thing.")).toBeNull();
		expect(closingLine("Review checklist: verify the export.")).toBeNull();
		expect(closingLine("It prints:\n```\nDone: false")).toBeNull();
	});
});
