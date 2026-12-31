import { expect, test } from "bun:test";
import { mentionedPage } from "./mentionedPage";

const page = (title: string, at: number) => ({
	title,
	at,
	source: { kind: "private" as const, page: title },
});
const PAGES = [page("Dark mode: verify", 1), page("Plan", 2)];
const titleFor = (line: string) => mentionedPage(line, PAGES)?.title;

test("takes the page a line names, then the newest where it points at one", () => {
	expect(titleFor('The page "Dark mode: verify" has both.')).toBe(
		"Dark mode: verify",
	);
	expect(titleFor("The page in the sidebar.")).toBe("Plan");
	expect(titleFor("Look at the next message on your watch.")).toBeUndefined();
	expect(mentionedPage("The page.", [])).toBeNull();
});
