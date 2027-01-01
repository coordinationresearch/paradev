import { expect, test } from "bun:test";
import { boxDraft, waitingBoxRow } from "./fleet-answer-box";

const LINE = "─".repeat(60);
const NAMED = `${"─".repeat(40)} Work name ─`;
const STATUS = [
	"  Model │ 41% left",
	"  ⏵⏵ bypass permissions on (shift+tab to cycle)",
];
const REPLY = ["⏺ Ship the blue icon?", "", "✻ Crunched for 12s", ""];
const box = (input: string, { top = LINE, under = STATUS } = {}) => [
	...REPLY,
	top,
	input,
	LINE,
	...under,
];

test.each([
	["alone", box("❯")],
	["with its cursor's no-break space", box("❯\u00a0")],
	["under a named line", box("❯", { top: NAMED })],
	["over empty rows", [...box("❯"), "", ""]],
	["with no status rows", box("❯", { under: [] })],
])("an empty box %s takes an answer", (_name, rows) => {
	const row = waitingBoxRow(rows);
	expect(row).toBe(rows.findLastIndex((text) => text.startsWith("❯")));
});

test.each([
	["an empty screen", []],
	["a shell", ["~/code main", "❯ "]],
	["Codex", ["› ", "  gpt · 40% left"]],
	[
		"a shell under a box that Claude Code left",
		box("❯", { under: [...STATUS, "zsh: killed     claude", "me@mac ~ %"] }),
	],
	["a prompt right under one", box("❯", { under: ["➜  code git:(main)"] })],
	[
		"a box quoted in a reply",
		["⏺ It looks like this:", `  ${LINE}`, "  ❯", `  ${LINE}`, "", ""],
	],
	["a draft", box("❯ no, the green one")],
	[
		"a draft of two lines",
		[...REPLY, LINE, "❯ no", "  the green one", LINE, ...STATUS],
	],
	[
		"a draft whose last line is empty",
		[...REPLY, LINE, "❯ no", "", LINE, ...STATUS],
	],
	["a bash line", box("! ls")],
	["a menu", [...REPLY, LINE, "❯ 1. Yes", "  2. No", LINE]],
	["a menu under the box", box("❯", { under: ["  ❯ /clear", "    /compact"] })],
	[
		"a numbered menu under the box",
		box("❯", { under: ["  1. Yes", "  2) No"] }),
	],
	["a dialog under the box", box("❯", { under: ["  │ ❯ Allow"] })],
	["a rule too short for a box", [...REPLY, LINE, "❯", "─", ...STATUS]],
	["an agent at work", box("❯", { under: ["  esc to interrupt"] })],
	["a spinner in a narrow pane", ["✻ Booping… (3s)", "", ...box("❯").slice(4)]],
	[
		"a spinner over its tasks",
		["✶ Booping…", "  ⎿  ☐ One", "     ☐ Two", "", ...box("❯").slice(4)],
	],
])("%s takes none", (_name, rows) => {
	expect(waitingBoxRow(rows)).toBeNull();
});

test.each<[string, string[], string | null]>([
	["an empty box", box("❯\u00a0"), ""],
	["a draft", box("❯ no, the green one"), "no, the green one"],
	["a draft under a named line", box("❯ no", { top: NAMED }), "no"],
	["a new line alone", [LINE, "❯", "", LINE, ...STATUS], "\n"],
	["a bash line", box("! ls"), "! ls"],
	["a bash line just begun", box("!"), "!"],
	["a numbered draft", box("❯ 1. Ship it"), "1. Ship it"],
	["a shell", ["~/code main", "❯ ls"], null],
	["an empty screen", [], null],
])("the draft in %s", (_name, rows, draft) => {
	expect(boxDraft(rows)).toBe(draft);
});
