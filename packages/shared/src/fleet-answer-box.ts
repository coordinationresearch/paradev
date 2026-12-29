const PROMPT = "❯";
/** It takes the place of `PROMPT` once the user types it. */
const BASH = "!";
const LINE = /^[─━]{10,}$/;
/** The box's top line may carry the session's name or a note at its right end. */
const TOP_LINE = /^[─━]{10}/;
const MENU_ROW = /❯|^\s*\d+[.)]\s/;
/** Claude Code indents what it writes under its box. A shell's prompt starts at the edge. */
const STATUS_ROW = /^(\s{2}|$)/;
/** "✻ Booping…", over the box while the agent works. Its last row, "✻ Crunched for 1s", has no "…". */
const SPINNER = /^\s*[·✢✳✶✻✽*]\s.*…/;
/** The agent's list of tasks can stand between the spinner and the box. */
export const ROWS_ABOVE = 24;

/** What stands in Claude Code's input box, "" when that's nothing, or null when the screen has no such box. A menu between the same two lines reads as a draft. */
export function boxDraft(rows: readonly string[]): string | null {
	const bottom = rows.map((row) => LINE.test(row.trimEnd())).lastIndexOf(true);
	const top = rows
		.slice(0, Math.max(0, bottom))
		.map((row) => TOP_LINE.test(row))
		.lastIndexOf(true);
	const box = rows.slice(top + 1, Math.max(0, bottom));
	const first = top < 0 ? undefined : box[0];
	if (first?.startsWith(BASH)) return box.join("\n");
	if (!first?.startsWith(PROMPT)) return null;
	const text = box.join("\n").slice(PROMPT.length);
	return box.length === 1 ? text.trim() : text;
}

/**
 * Which row is Claude Code's empty input box, when the screen ends in one and
 * the agent is done. Null for a draft, a menu or a dialog there, which would go
 * out with an answer, or take its Return. Codex and shells draw no such box.
 */
export function waitingBoxRow(rows: readonly string[]): number | null {
	const bottom = rows.map((row) => LINE.test(row.trimEnd())).lastIndexOf(true);
	if (bottom < 2) return null;
	const under = rows.slice(bottom + 1);
	if (!under.every((row) => STATUS_ROW.test(row))) return null;
	if (under.some((row) => MENU_ROW.test(row))) return null;
	// A narrow pane cuts this short, and then the spinner says it.
	if (under.some((row) => row.includes("esc to interrupt"))) return null;
	if (rows[bottom - 1]?.trimEnd() !== PROMPT) return null;
	if (!TOP_LINE.test(rows[bottom - 2] ?? "")) return null;
	const above = rows.slice(Math.max(0, bottom - 2 - ROWS_ABOVE), bottom - 2);
	return above.some((row) => SPINNER.test(row)) ? null : bottom - 1;
}
