import { describe, expect, test } from "bun:test";
import type { Terminal } from "@xterm/xterm";
import { isTypedIn, takeWords } from "./takeWords";

const WIDTH = 40;
const LINE = "─".repeat(WIDTH);
const HINT = "Ask Codex to do anything";

interface Ways {
	agentId?: "claude" | "codex";
	/** How many looks find the box still empty. */
	late?: number;
	isStuck?: boolean;
	opensMenu?: boolean;
}

/** An agent's box, which draws `rows` and clears as Claude and Codex do. */
function agent(
	rows: string[],
	{ agentId = "claude", late = 0, isStuck, opensMenu }: Ways = {},
) {
	const hint = agentId === "codex" ? HINT : "";
	let box = rows;
	let looks = 0;
	let writes = 0;
	const mark = agentId === "claude" ? "❯\u00a0" : "› ";
	const client = {
		terminal: {
			snapshot: {
				query: async () => {
					if (opensMenu && writes > 0) return { text: "$ " };
					const shown = looks++ < late ? [""] : box;
					const text = shown.join("\n  ") || hint;
					return { text: ["done", LINE, mark + text, LINE, "  on"].join("\n") };
				},
			},
			writeInput: {
				mutate: async ({ data }: { data: string }) => {
					writes++;
					const clears = data.includes("\x15") && data.endsWith("\x0b");
					if (!isStuck && clears) box = [""];
				},
			},
		},
	} as unknown as Parameters<typeof takeWords>[0]["client"];
	const take = (
		typed: string,
		isTyped: boolean | null | (() => boolean) = () => box.some(Boolean),
	) =>
		takeWords({
			client,
			workspaceId: "w",
			terminalId: "t",
			agentId,
			typed,
			isTyped: typeof isTyped === "function" ? isTyped : () => isTyped,
			wait: async () => {},
		});
	return { take, box: () => box, writes: () => writes };
}

describe("takeWords", () => {
	test.each([
		"claude",
		"codex",
	] as const)("takes half a sentence out of %s's box", async (agentId) => {
		const { take, box } = agent(["no i think we've"], { agentId });
		expect(await take("no i think we've ")).toEqual({
			words: "no i think we've ",
			left: "",
		});
		expect(box()).toEqual([""]);
	});

	test("waits for the last keys to be drawn", async () => {
		const { take } = agent(["no wait"], { late: 2 });
		expect(await take("no wait")).toEqual({ words: "no wait", left: "" });
	});

	test("takes a long paste, which Claude draws as its number", async () => {
		const paste = "a\nb\nc\nd\ne";
		const { take } = agent(["[Pasted text #1 +4 lines]"]);
		expect(await take(paste)).toEqual({ words: paste, left: "" });
		const unsure = agent(["[Pasted text #1 +4 lines]"]);
		expect(await unsure.take(paste, null)).toEqual({ words: null, left: null });
		const other = agent(["[Pasted text #1 +9 lines]"]);
		expect(await other.take(paste)).toEqual({
			words: null,
			left: "[Pasted text #1 +9 lines]",
		});
	});

	test("reads the words from the screen after the app restarted", async () => {
		const rows = [
			"a first line that is too long for a",
			"row",
			"",
			"a new line",
		];
		for (const agentId of ["claude", "codex"] as const) {
			expect(await agent(rows, { agentId }).take("")).toEqual({
				words: "a first line that is too long for a row\n\na new line",
				left: "",
			});
		}
	});

	test("keeps an address whole, or leaves it when the screen can't tell", async () => {
		const link = `https://example.com/${"a".repeat(40)}`;
		const wrapped = agent([link.slice(0, 36), link.slice(36)]);
		expect(await wrapped.take("")).toEqual({ words: link, left: "" });
		const rows = ["see https://example.com/", "a".repeat(37), "aaa"];
		const codex = agent(rows, { agentId: "codex" });
		const { words, left } = await codex.take("");
		expect([words, left, codex.writes()]).toEqual([null, rows.join("\n"), 0]);
	});

	test("takes what is drawn when the user changed only a space", async () => {
		expect(await agent(["a bc"]).take("abc ")).toEqual({
			words: "a bc",
			left: "",
		});
		const unsure = agent(["a bc"]);
		expect(await unsure.take("abc ", null)).toEqual({
			words: null,
			left: null,
		});
		expect(unsure.writes()).toBe(0);
	});

	test("clears nothing more once the box is gone", async () => {
		const gone = agent(["no wait"], { opensMenu: true });
		expect(await gone.take("no wait")).toEqual({
			words: "no wait",
			left: null,
		});
		expect(gone.writes()).toBe(1);
	});

	test("words that match Codex's hint are not taken for it", async () => {
		const codex = agent([HINT], { agentId: "codex" });
		expect(await codex.take(HINT)).toEqual({ words: HINT, left: "" });
	});

	test("leaves words nobody knows are the user's, and a menu", async () => {
		const unknown = agent(["something"]);
		expect(await unknown.take("else", null)).toEqual({
			words: null,
			left: null,
		});
		const menu = agent(["/model", "1. Opus"]);
		expect(await menu.take("x")).toEqual({ words: null, left: null });
		expect([unknown.box(), menu.box()]).toEqual([
			["something"],
			["/model", "1. Opus"],
		]);
	});

	test("forgets a draft that the box no longer has", async () => {
		expect(await agent([""]).take("gone")).toEqual({ words: null, left: "" });
		const hint = agent([""], { agentId: "codex" });
		expect(await hint.take("gone", false)).toEqual({ words: null, left: "" });
	});

	test("gives no copy of words that it couldn't clear", async () => {
		const { take } = agent(["no wait"], { isStuck: true });
		expect(await take("no wait")).toEqual({ words: null, left: "no wait" });
	});
});

test("only words that aren't dim are typed", () => {
	const terminal = (text: string, dim: boolean, ...more: string[]) => {
		const rows = [LINE, `❯\u00a0${text}`, ...more, LINE];
		return {
			rows: rows.length,
			buffer: {
				active: {
					baseY: 0,
					getLine: (at: number) => ({
						translateToString: () => rows[at],
						getCell: (col: number) => ({
							getChars: () => rows[at][col] ?? "",
							isDim: () => (dim ? 1 : 0),
							isInverse: () => 0,
						}),
					}),
				},
			},
		} as unknown as Terminal;
	};
	expect(isTypedIn(terminal("no wait", false), "claude")).toBe(true);
	expect(isTypedIn(terminal("Yes, planes please", true), "claude")).toBe(false);
	expect(isTypedIn(terminal("", false), "claude")).toBe(false);
	expect(isTypedIn(terminal("", false, "  second"), "claude")).toBe(true);
	const queued = terminal("Press up to edit queued messages", false);
	expect(isTypedIn(queued, "claude")).toBe(false);
});
