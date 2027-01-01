/** Rows from the bottom that can hold the box, with the agent's task list under it. */
const ROWS = 40;
/** Claude Code puts a no-break space after its box's mark, and a plain one after a sent message's. */
const CLAUDE_BOX = /^❯\u00a0/;
const CODEX_BOX = /^› (?!\d+\.\s)/;
const MENU_ROW = /^\s*[❯›]|^\s*\d+[.)]\s/;
const MENU_KEYS =
	/\b(enter|esc) to (confirm|select|cancel|go back|close|exit)\b/i;
/** Claude Code shows this under its box, which still takes words. */
const LIMIT_NOTICE = /Continuing automatically[^·\n]*\s*·\s*esc\s+to\s+cancel/;

/** Both boxes end with a line. */
const BOX_END = /^─{10,}/;
const PASTED = /\[Pasted text #\d+/;
const ONE_PASTE = /^\[Pasted text #\d+(?: \+(\d+) lines?)?\]$/;
const QUEUE_HINT = "Press up to edit queued messages";

/** Which row the agent's box starts on, or -1. */
export function boxStart(
	agentId: "claude" | "codex",
	rows: readonly string[],
): number {
	const mark = agentId === "claude" ? CLAUDE_BOX : CODEX_BOX;
	const at = rows.findLastIndex((row) => mark.test(row));
	return at < rows.length - ROWS ? -1 : at;
}

function rowsFromBox(
	agentId: "claude" | "codex",
	rows: readonly string[],
): string[] {
	const at = boxStart(agentId, rows);
	return at < 0 ? [] : rows.slice(at);
}

/** All the text in the agent's box as it's drawn, row by row. Null when a menu has its place, or its end isn't on the screen. */
export function boxRows(
	agentId: "claude" | "codex",
	rows: readonly string[],
): string[] | null {
	if (!agentBox(agentId, rows)) return null;
	const box = rowsFromBox(agentId, rows);
	const end = box.findIndex((row) => BOX_END.test(row));
	return end < 0
		? null
		: box.slice(0, end).map((row) => row.slice(2).trimEnd());
}

/**
 * What stands in the agent's input box, or null when a menu or a dialog has
 * its place: text sent then would pick something there.
 */
export function agentBox(
	agentId: "claude" | "codex",
	rows: readonly string[],
): { text: string } | null {
	const [box, ...under] = rowsFromBox(agentId, rows);
	if (box === undefined) return null;
	const hints = under.join("\n").replace(LIMIT_NOTICE, "");
	if (under.some((row) => MENU_ROW.test(row)) || MENU_KEYS.test(hints)) {
		return null;
	}
	return { text: box.slice(2).trim() };
}

const packed = (text: string) => text.replace(/\s+/g, "");

/** Whether they say the same, however the box wrapped it. */
export const sameWords = (a: string, b: string) => packed(a) === packed(b);
export const startsWith = (text: string, start: string) =>
	packed(text).startsWith(packed(start));

/** Claude Code 2.1.358 folds a longer paste, or one with more line breaks. */
const FOLD_LENGTH = 800;
const FOLD_BREAKS = 2;

/** Whether Claude's box would draw `text` as one paste with that many line breaks. */
export function foldsTo(text: string, pasteBreaks: number | null): boolean {
	const breaks = text.split("\n").length - 1;
	const isFolded = text.length > FOLD_LENGTH || breaks > FOLD_BREAKS;
	return isFolded && breaks === pasteBreaks;
}

/** All of Claude's box, or null when it isn't on the screen. */
export function claudeBox(rows: readonly string[]): {
	text: string;
	/** How many rows it's drawn on. */
	rows: number;
	/** Only the hint that messages wait their turn. */
	isQueue: boolean;
	/** It has a paste that is drawn as its number. */
	isPaste: boolean;
	/** The line breaks in that paste, when the box has nothing else. */
	pasteBreaks: number | null;
} | null {
	const box = rowsFromBox("claude", rows);
	const end = box.findIndex((row) => BOX_END.test(row));
	if (end < 0) return null;
	const drawn = box.slice(0, end);
	const text = drawn.join("\n").slice(2).trim();
	const paste = ONE_PASTE.exec(text);
	return {
		text,
		rows: drawn.length,
		isQueue: sameWords(text, QUEUE_HINT),
		isPaste: PASTED.test(text),
		pasteBreaks: paste && Number(paste[1] ?? 0),
	};
}
