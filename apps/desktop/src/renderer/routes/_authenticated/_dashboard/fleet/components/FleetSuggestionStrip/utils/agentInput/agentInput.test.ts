import { expect, test } from "bun:test";
import type { Terminal } from "@xterm/xterm";
import { agentInput } from "./agentInput";

/** Text drawn dim is between "~" marks. */
function terminalOf(rows: string[], { above = 0, up = 0 } = {}): Terminal {
	const lines = rows.map((row) => {
		let isDim = false;
		const cells: { text: string; isDim: boolean }[] = [];
		for (const text of row) {
			if (text === "~") isDim = !isDim;
			else cells.push({ text, isDim });
		}
		return cells;
	});
	return {
		rows: rows.length - above,
		buffer: {
			active: {
				baseY: above,
				viewportY: above - up,
				getLine: (at: number) =>
					lines[at] && {
						translateToString: () =>
							lines[at]
								.map(({ text }) => text)
								.join("")
								.trimEnd(),
						getCell: (col: number) => ({
							getChars: () => lines[at][col]?.text ?? "",
							isDim: () => (lines[at][col]?.isDim ? 1 : 0),
							isBgRGB: () => true,
							getBgColor: () => 0x0a1b2c,
						}),
					},
			},
		},
	} as unknown as Terminal;
}

const REPLY = ["• Quick: ship the blue icon?", "", "  Worked for 4s", "", ""];
const HINT = "› ~Ask Codex to do anything~";
const GPT = "  GPT medium · Context 11% used";
const STATUS = ["", GPT, "  ← for agents"];
const codex = (input = HINT, under = STATUS, above = REPLY) => [
	...above,
	input,
	...under,
];
const band = { color: "#0a1b2c" };

test.each([
	["alone", codex()],
	["over empty rows", codex(HINT, [...STATUS, "", ""])],
	["beside a new session's dots", codex(`${HINT} ⠋⠙`)],
	[
		"with Esc for its last message",
		codex(HINT, ["", GPT, "  esc again to edit"]),
	],
])("Codex's empty box %s waits for an answer", (_name, rows) => {
	expect(agentInput(terminalOf(rows))).toEqual({
		waitingRow: REPLY.length,
		draft: null,
		band,
	});
});

test("its row counts from the top of the screen", () => {
	const input = agentInput(terminalOf(codex(), { above: 3 }));
	expect(input?.waitingRow).toBe(REPLY.length - 3);
});

test.each<[string, string[], string | null]>([
	["a draft", codex("› no, the green one"), "no, the green one"],
	[
		"a draft of two lines",
		codex("› no,", ["  the green one", ...STATUS]),
		"no,\nthe green one",
	],
	["words beside a dim one", codex("› no ~hint~"), "no hint"],
	[
		"Codex at work",
		codex(HINT, STATUS, ["• Working (3s • esc to interrupt)", ""]),
		null,
	],
	[
		"Codex writing",
		codex(HINT, ["", GPT, "  ← for agents · esc to interrupt"]),
		null,
	],
	["its keys over the box", codex(HINT, ["", GPT, "  ? / esc close"]), null],
	["a key hint under the box", codex(HINT, ["", GPT, "  esc to close"]), null],
	[
		"a choice over the box",
		codex(HINT, STATUS, ["  Try Astra? · enter select · esc dismiss", ""]),
		null,
	],
	[
		"a menu under the box",
		codex(HINT, ["", "  › /model", "    /new", GPT]),
		null,
	],
])("%s takes no answer", (_name, rows, draft) => {
	expect(agentInput(terminalOf(rows))).toEqual({
		waitingRow: null,
		draft,
		band,
	});
});

test.each([
	["a menu", codex("› 1. Yes", ["  2. No"])],
	["dim text", codex(HINT, ["", "  me@mac ~ %"])],
	["a message the user sent", codex("› ship it", ["", "• Shipped."])],
	["a shell under a box Codex left", codex(HINT, [...STATUS, "me@mac ~ %"])],
	["a bash line", codex("› an earlier message", ["", "! ls", ...STATUS])],
	["a shell", ["~~/code main", "$ ls"]],
	["an empty screen", [""]],
])("%s isn't a box", (_name, rows) => {
	expect(agentInput(terminalOf(rows))).toBeNull();
});

test("a screen the user scrolled up says nothing", () => {
	expect(agentInput(terminalOf(codex(), { above: 3, up: 1 }))).toBeNull();
});

test("Claude's box has a line under it and no band", () => {
	const line = "─".repeat(60);
	const claude = (input: string) => ["⏺ Ship it?", "", line, input, line];
	expect(agentInput(terminalOf(claude("❯ ")))).toEqual({
		waitingRow: 3,
		draft: "",
	});
	expect(agentInput(terminalOf(claude("❯ no")))).toEqual({
		waitingRow: null,
		draft: "no",
	});
});
