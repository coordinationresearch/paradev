import {
	boxDraft,
	ROWS_ABOVE,
	waitingBoxRow,
} from "@superset/shared/fleet-answer-box";
import type { IBufferLine, Terminal } from "@xterm/xterm";
import { liveRows } from "../liveRows";

/** Codex's mark. A numbered row after it is a menu's. */
const CODEX_MARK = /^› (?!\d+[.)]\s)/;
/** "GPT-6.3 Astra medium · Context 11% used", which Codex keeps under its box. Other dim text has none. */
const CODEX_STATUS = /^ {2}\S.* · Context \d+% (used|left)\b/;
/** Codex indents what it writes under its box: the rest of a draft, then its status. */
const UNDER_CODEX = /^(\s{2}|$)/;
/** What stands under the box when Return isn't for it: a menu, or a key that closes one or stops Codex. */
const CODEX_BUSY = /[❯›]|^\s*\d+[.)]\s|\besc (?!again to edit)/;
/** The keys of a choice drawn over the box, which would get the user's Return. */
const CODEX_CHOICE =
	/· (esc|enter) (dismiss|select|close|back|cancel|confirm)\b/;
/** The dots that move beside the hint of a new session. */
const DOTS = /[\u2800-\u28ff]/g;
/** "• Working (12s • esc to interrupt)", over the box while Codex works. While it writes, only the row under the box says so. */
const CODEX_WORKS = /^\s*[•◦]\s.*\besc to interrupt\b/;

/** An agent's input box, where the screen ends in one. */
export interface AgentInput {
	/** Its row on the screen while it's empty and the agent waits, else null. */
	waitingRow: number | null;
	/** What the user has typed there, or null when nothing on the screen says. */
	draft: string | null;
	/** Codex draws its box as a band of this color, with no line under it. */
	band?: { color: string | undefined };
}

/** Codex draws its hint in an empty box dim, and what the user types not. */
function isHint(line: IBufferLine, length: number): boolean {
	let isDim = false;
	for (let col = 2; col < length; col++) {
		const cell = line.getCell(col);
		if (!cell?.getChars().replace(DOTS, "").trim()) continue;
		if (!cell.isDim()) return false;
		isDim = true;
	}
	return isDim;
}

function colorOf(line: IBufferLine): string | undefined {
	const cell = line.getCell(0);
	if (!cell?.isBgRGB()) return undefined;
	return `#${cell.getBgColor().toString(16).padStart(6, "0")}`;
}

function codexInput(
	{ buffer: { active } }: Terminal,
	{ rows, above }: { rows: string[]; above: number },
): AgentInput | null {
	const at = rows.findLastIndex((row) => CODEX_MARK.test(row));
	const line =
		at < above ? undefined : active.getLine(active.baseY + at - above);
	const under = rows.slice(at + 1);
	if (
		!line ||
		!under.every((row) => UNDER_CODEX.test(row)) ||
		!under.some((row) => CODEX_STATUS.test(row))
	) {
		return null;
	}
	const band = { color: colorOf(line) };
	if (!isHint(line, rows[at].length)) {
		const end = under.findIndex((row) => row.trim() === "");
		const rest = end < 0 ? under : under.slice(0, end);
		const draft = [rows[at], ...rest].map((row) => row.slice(2)).join("\n");
		return { waitingRow: null, draft, band };
	}
	const over = rows.slice(Math.max(0, at - ROWS_ABOVE), at);
	const isBusy =
		under.some((row) => CODEX_BUSY.test(row)) ||
		over.some((row) => CODEX_WORKS.test(row) || CODEX_CHOICE.test(row));
	return { waitingRow: isBusy ? null : at - above, draft: null, band };
}

/** What Claude's or Codex's input box shows, or null while the user has scrolled up or the screen has no such box. */
export function agentInput(terminal: Terminal): AgentInput | null {
	const live = liveRows(terminal);
	if (!live) return null;
	const row = waitingBoxRow(live.rows);
	if (row !== null) {
		return {
			waitingRow: row < live.above ? null : row - live.above,
			draft: "",
		};
	}
	const draft = boxDraft(live.rows);
	return draft === null
		? codexInput(terminal, live)
		: { waitingRow: null, draft };
}
