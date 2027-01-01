import {
	boxRows,
	boxStart,
	claudeBox,
	foldsTo,
} from "@superset/shared/fleet-agent-terminal";
import type { Terminal } from "@xterm/xterm";
import type { HostServiceClient } from "renderer/lib/host-service-client";
import { lastRows } from "../lastRows";

interface Client {
	terminal: Pick<HostServiceClient["terminal"], "snapshot" | "writeInput">;
}

type AgentId = "claude" | "codex";

/** Ctrl+U and Ctrl+K clear a row to its start and to its end, or join it to the next one. */
const TO_START = "\x15";
const TO_END = "\x0b";
const LOOK_MS = 100;
const LOOKS = 5;
const READ_MS = 5_000;
const PASTED = /\[Pasted text #\d+/;
const RULE = /^─{10,}/;

const packed = (text: string) => text.replace(/\s+/g, "");

/**
 * Whether the agent's box shows words someone typed, or null when it isn't on
 * the screen. The agent's own hints and suggestions are dim.
 */
export function isTypedIn(
	terminal: Pick<Terminal, "buffer" | "rows">,
	agentId: AgentId,
): boolean | null {
	const rows = lastRows(terminal);
	const at = boxStart(agentId, rows);
	const box = boxRows(agentId, rows);
	if (!box) return null;
	if (claudeQueues(agentId, rows)) return false;
	const { active } = terminal.buffer;
	const cells = box
		.flatMap((row, n) => {
			const line = active.getLine(active.baseY + at + n);
			return Array.from(row, (_, col) => line?.getCell(col + 2));
		})
		.filter((cell) => cell?.getChars().trim());
	// The cursor can stand on the first letter of a suggestion, which isn't dim then.
	const sure = cells.length > 1 ? cells.slice(1) : cells;
	return sure.some((cell) => cell && !cell.isDim() && !cell.isInverse());
}

const claudeQueues = (agentId: AgentId, rows: readonly string[]) =>
	agentId === "claude" && claudeBox(rows)?.isQueue === true;

/** The columns each box leaves empty beside its text, as Claude Code 2.1.358 and Codex draw it. */
const MARGIN = { claude: 4, codex: 3 };
/** A row that ends so had a space after it. Codex also wraps after a slash or a hyphen. */
const ENDS_WORD = /[\p{Script=Latin}\p{N}.,;:!?)'"’”]$/u;

/** The drawn rows as the user wrote them, or null when the screen can't tell. */
function unwrapped(
	agentId: AgentId,
	box: readonly string[],
	width: number,
): string | null {
	const room = width - MARGIN[agentId];
	let text = box[0] ?? "";
	for (const [n, row] of box.slice(1).entries()) {
		const above = box[n];
		const [word] = row.split(" ");
		const lastWord = above.slice(above.lastIndexOf(" ") + 1);
		const isOneWord = lastWord.length + word.length > room;
		if (!above || above.length + 1 + word.length <= room) text += "\n";
		else if (isOneWord && above.length !== room) return null;
		else if (!isOneWord && !ENDS_WORD.test(above)) return null;
		else if (!isOneWord) text += " ";
		text += row;
	}
	return text.trim();
}

/** Whether the rows are `typed`, wrapped. Spaces inside a row count: the user may have changed them. */
function isWrapped(box: readonly string[], typed: string): boolean {
	const rows = box
		.filter((row) => row.trim())
		.map((row) => row.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
	return new RegExp(`^\\s*${rows.join("\\s*")}\\s*$`).test(typed);
}

/** What the user typed, when that is what the box shows. */
function asTyped(
	agentId: AgentId,
	rows: readonly string[],
	box: readonly string[],
	typed: string,
	isHis: boolean,
): string | null {
	if (!typed.trim()) return null;
	if (isWrapped(box, typed)) return typed;
	// Claude shows only how many lines a paste has, which another could have too.
	if (!isHis) return null;
	const pasteBreaks = agentId === "claude" && claudeBox(rows)?.pasteBreaks;
	return typeof pasteBreaks === "number" && foldsTo(typed, pasteBreaks)
		? typed
		: null;
}

/**
 * Takes the words the user typed in an agent's own box out of it, so the chat can
 * have them. `words` is null when none came out. `left` is what the box still
 * has of the user's, or null when nobody knows.
 * The caller holds the terminal's keys, so nothing the user types there is cleared.
 */
export async function takeWords({
	client,
	agentId,
	typed,
	isTyped,
	wait = (ms) => new Promise((done) => setTimeout(done, ms)),
	...target
}: {
	client: Client;
	workspaceId: string;
	terminalId: string;
	agentId: AgentId;
	/** What the user typed there, as far as this window saw. */
	typed: string;
	/** Whether this window's own screen shows typed words in the box. Null when it has none. */
	isTyped: () => boolean | null;
	wait?: (ms: number) => Promise<unknown>;
}): Promise<{ words: string | null; left: string | null }> {
	const look = async () => {
		const { text } = await client.terminal.snapshot.query(target, {
			signal: AbortSignal.timeout(READ_MS),
		});
		const rows = text.split("\n");
		if (claudeQueues(agentId, rows)) return { rows, box: [] as string[] };
		const box = boxRows(agentId, rows);
		return box && { rows, box };
	};
	const textOf = (box: readonly string[]) => box.join("\n").trim();

	const first = await look();
	let seen = first;
	let words: string | null = null;
	// A key the user just typed can take a moment to be drawn.
	for (let looks = 1; ; looks++) {
		words =
			seen && asTyped(agentId, seen.rows, seen.box, typed, isTyped() === true);
		if ((words !== null && isTyped() !== false) || looks === LOOKS) break;
		await wait(LOOK_MS);
		seen = await look();
	}
	if (!seen) return { words: null, left: null };
	const drawn = textOf(seen.box);
	const isHis = isTyped();
	// An empty box, or one with only the agent's own hint.
	if (!drawn || isHis === false) return { words: null, left: "" };
	if (words === null) {
		if (!isHis) return { words: null, left: null };
		const isStill = first !== null && textOf(first.box) === drawn;
		const width = seen.rows.findLast((row) => RULE.test(row))?.length ?? 0;
		if (isStill && !PASTED.test(drawn)) {
			words = unwrapped(agentId, seen.box, width);
		}
		if (words === null) return { words: null, left: drawn };
	}

	const presses = seen.box.length * 2;
	const keys = TO_START.repeat(presses) + TO_END.repeat(presses);
	let left = drawn;
	let isThere = true;
	let wasSeen = false;
	for (let looks = 0; looks < LOOKS && left; looks++) {
		// Without the box, the keys would go to a menu or a shell.
		if (isThere) {
			await client.terminal.writeInput
				.mutate({ ...target, data: keys })
				.catch(() => null);
		}
		await wait(LOOK_MS);
		const now = await look().catch(() => null);
		isThere = now !== null;
		if (!now) continue;
		wasSeen = true;
		const text = textOf(now.box);
		const shows = isTyped();
		if (!text || shows === false) left = "";
		else if (packed(drawn).includes(packed(text))) left = text;
		// Someone typed something new, or Codex drew its hint.
		else return { words, left: shows ? text : "" };
	}
	// Twice is better than lost.
	if (!wasSeen) return { words, left: null };
	return left === drawn ? { words: null, left } : { words, left };
}
