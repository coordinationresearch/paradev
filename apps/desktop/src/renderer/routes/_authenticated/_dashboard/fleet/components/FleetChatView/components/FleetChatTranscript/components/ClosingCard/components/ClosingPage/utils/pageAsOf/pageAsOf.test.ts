import { expect, test } from "bun:test";
import { pageAsOf } from "./pageAsOf";

const page = (title: string, at: number) => ({
	title,
	at,
	source: { kind: "private" as const, page: title },
});
const VERSIONS: Record<string, number[]> = {
	Proof: [2, 9],
	Later: [7],
};
const titleAt = (
	line: string,
	writtenAt: number,
	pages = PAGES,
	startedAt = writtenAt,
) =>
	pageAsOf(line, pages, startedAt, writtenAt, ({ title }) => VERSIONS[title])
		?.title;
const PAGES = [page("Plan", 1), page("Proof", 9), page("Later", 7)];

test("a line keeps the page it meant once others go up", () => {
	expect(titleAt("The page.", 3)).toBe("Proof");
	expect(titleAt("The page.", 8)).toBe("Later");
	expect(titleAt("The page.", 9)).toBe("Proof");
	expect(titleAt('The page "Plan".', 9)).toBe("Plan");
	expect(titleAt("Try the build.", 10)).toBeUndefined();
});

test("a page made after the line, or deleted, isn't its page", () => {
	expect(titleAt("The page.", 3, [page("Later", 7)])).toBeUndefined();
	expect(titleAt("The page.", 3, [page("Plan", 1)])).toBe("Plan");
	expect(titleAt("The page, later.", 3)).toBe("Proof");
	expect(titleAt("The page, later.", 7)).toBe("Later");
});

test("it waits for the versions of a page that changed since", () => {
	const ask = (at: number) =>
		pageAsOf("The page.", PAGES, at, at, () => undefined);
	expect(ask(3)).toBeUndefined();
	expect(ask(9)?.title).toBe("Proof");
	expect(pageAsOf("Try it.", [PAGES[0]], 3, 3, () => undefined)).toBeNull();
});

test("a line that names none means the page its turn put up", () => {
	const line = "Tell me if a corner looks wrong.";
	expect(titleAt(line, 8, PAGES, 6)).toBe("Later");
	expect(titleAt(line, 6, PAGES, 3)).toBeUndefined();
	expect(titleAt(line, 3, PAGES, 1)).toBe("Proof");
});
