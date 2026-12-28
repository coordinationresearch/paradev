const PROMPT = "❯";
const LINE = /^[─━]{10,}$/;
/** The box's top line may carry the session's name or a note at its right end. */
const TOP_LINE = /^[─━]{10}/;
const MENU_ROW = /❯|^\s*\d+[.)]\s/;
/** Claude Code indents what it writes under its box. A shell's prompt starts at the edge. */
const STATUS_ROW = /^(\s{2}|$)/;
/** "✻ Booping…", over the box while the agent works. Its last row, "✻ Crunched for 1s", has no "…". */
const SPINNER = /^\s*[·✢✳✶✻✽*]\s.*…/;
/** The agent's list of tasks can stand between the spinner and the box. */
const ROWS_ABOVE = 24;

/**
 * Whether the screen ends in Claude Code's empty input box, with the agent
 * done. A draft, a menu or a dialog there would go out with an answer, or take
 * its Return. Codex and shells draw no such box.
 */
export function isWaitingBox(rows: readonly string[]): boolean {
	const bottom = rows.map((row) => LINE.test(row.trimEnd())).lastIndexOf(true);
	if (bottom < 2) return false;
	const under = rows.slice(bottom + 1);
	if (!under.every((row) => STATUS_ROW.test(row))) return false;
	if (under.some((row) => MENU_ROW.test(row))) return false;
	// A narrow pane cuts this short, and then the spinner says it.
	if (under.some((row) => row.includes("esc to interrupt"))) return false;
	if (rows[bottom - 1]?.trimEnd() !== PROMPT) return false;
	if (!TOP_LINE.test(rows[bottom - 2] ?? "")) return false;
	const above = rows.slice(Math.max(0, bottom - 2 - ROWS_ABOVE), bottom - 2);
	return !above.some((row) => SPINNER.test(row));
}
