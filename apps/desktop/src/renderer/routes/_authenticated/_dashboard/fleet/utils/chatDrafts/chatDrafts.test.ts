import { describe, expect, test } from "bun:test";
import { draftAfter, isDrafting } from "./chatDrafts";

const after = (...keys: string[]) => keys.reduce(draftAfter, "");

describe("draftAfter", () => {
	test("typing fills the prompt, and Return empties it", () => {
		expect(after("n", "o")).toBe("no");
		expect(after("n", "o", "\r")).toBe("");
	});

	test("deleting it all leaves it empty", () => {
		expect(after("n", "o", "\x7f", "\x7f", "\x7f")).toBe("");
		expect(after("no", " ", "wait", "\x1b\x7f")).toBe("no ");
		expect(after("no wait", "\x15")).toBe("");
		// ⌃U and ⌃C in the kitty protocol.
		expect(after("no wait", "\x1b[117;5u")).toBe("");
		expect(after("no wait", "\x1b[99;5u")).toBe("");
	});

	test("a paste counts as typing, and line breaks stay", () => {
		expect(after("\x1b[200~a\rb\x1b[201~")).toBe("a\nb");
		expect(after("a", "\x1b\r", "b")).toBe("a\nb");
	});

	test("arrows, Escape and scrolling type nothing", () => {
		expect(after("\x1b[A", "\x1b", "\x1b[<64;10;10M", "\x1bOB")).toBe("");
	});
});

test("a draft counts only while the agent it was typed to is open", () => {
	const drafts = { old: "no, wait" };
	const open = { endedAt: null };
	expect(isDrafting(drafts, new Map([["old", open]]))).toBe(true);
	expect(isDrafting(drafts, new Map([["new", open]]))).toBe(false);
	expect(isDrafting(drafts, new Map([["old", { endedAt: 5 }]]))).toBe(false);
	expect(isDrafting({ old: "" }, new Map([["old", open]]))).toBe(false);
});
