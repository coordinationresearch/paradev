/** The part of a prompt, a reply or a former name around the first words found together. */
export interface MessageSnippet {
	/** The user said it, not the agent. */
	fromUser: boolean;
	/** A name the workspace had before, and nobody's message. */
	isFormerName?: boolean;
	before: string;
	match: string;
	after: string;
}

export interface MessageHit extends MessageSnippet {
	workspaceId: string;
	/** Which of the asked words its messages have. */
	found: string[];
}

export interface MessageLine {
	fromUser: boolean;
	isFormerName?: boolean;
	text: string;
	/** `text` in lower case, with the same offsets. */
	lower: string;
}

/** Words to look for. More than this is a sentence, not a search. */
const MOST_WORDS = 8;
/** One or two letters begin too many words to say anything. */
const LEAST_LETTERS = 3;
const BEFORE = 24;
const AFTER = 110;

/** The letter or digit that starts at an offset, whole ("𐐀" is two units). */
function letterAt(text: string, at: number): string {
	const code = text.codePointAt(at);
	const character = code === undefined ? "" : String.fromCodePoint(code);
	return /[\p{L}\p{N}]/u.test(character) ? character : "";
}

/** Whether a letter or digit ends right before an offset. */
const followsLetter = (text: string, at: number) =>
	letterAt(text, at - 1) !== "" ||
	(/[\uDC00-\uDFFF]/.test(text[at - 1] ?? "") && letterAt(text, at - 2) !== "");

/** In lower case with the same offsets: "İ" gets longer, and is cut to "i". */
function lowered(line: string): string {
	const lower = line.toLowerCase();
	if (lower.length === line.length) return lower;
	return Array.from(line, (character) => {
		const small = character.toLowerCase();
		return small.slice(0, character.length);
	}).join("");
}

/** A prompt or reply a line, as the stage hook lists them. */
export function toLines(text: string, fromUser: boolean): MessageLine[] {
	return text
		.split("\n")
		.filter(Boolean)
		.map((line) => ({ fromUser, text: line, lower: lowered(line) }));
}

export function toFormerNames(text: string): MessageLine[] {
	return toLines(text, false).map((line) => ({ ...line, isFormerName: true }));
}

export function messageWords(query: string): string[] {
	const words = lowered(query)
		.split(/[^\p{L}\p{N}]+/u)
		.filter(Boolean);
	return [...new Set(words)];
}

function wordStart(lower: string, word: string): number {
	let at = lower.indexOf(word);
	while (at >= 0) {
		if (!followsLetter(lower, at)) return at;
		at = lower.indexOf(word, at + 1);
	}
	return -1;
}

function wordEnd(text: string, at: number): number {
	let end = at;
	for (let next = letterAt(text, end); next; next = letterAt(text, end)) {
		end += next.length;
	}
	return end;
}

function snippetAt(
	{ text, lower, fromUser, isFormerName }: MessageLine,
	at: number,
	words: string[],
): MessageSnippet {
	let end = wordEnd(text, at);
	for (;;) {
		const gap = /^[^\p{L}\p{N}]+/u.exec(text.slice(end))?.[0].length ?? 0;
		const next = end + gap;
		if (gap === 0 || !words.some((word) => lower.startsWith(word, next))) break;
		end = wordEnd(text, next);
	}
	let from = Math.max(0, at - BEFORE);
	if (from > 0) {
		const space = text.indexOf(" ", from);
		from = space >= 0 && space < at ? space + 1 : at;
	}
	let to = Math.min(text.length, end + AFTER);
	if (to < text.length) {
		const space = text.lastIndexOf(" ", to);
		if (space > end) to = space;
	}
	return {
		fromUser,
		...(isFormerName && { isFormerName }),
		before: (from > 0 ? "…" : "") + text.slice(from, at),
		match: text.slice(at, end),
		after: text.slice(end, to) + (to < text.length ? "…" : ""),
	};
}

/**
 * Where the words begin a word in one workspace's messages. The snippet is
 * the line with the most of them: a former name, then the user's own, then the
 * agent's.
 */
export function findInLines(
	lines: MessageLine[],
	words: string[],
): Omit<MessageHit, "workspaceId"> | null {
	const found = new Set<string>();
	let best: { count: number; line: MessageLine; at: number } | null = null;
	for (const line of lines) {
		let count = 0;
		let first = -1;
		for (const word of words) {
			const at = wordStart(line.lower, word);
			if (at < 0) continue;
			found.add(word);
			count += 1;
			if (first < 0 || at < first) first = at;
		}
		if (count > (best?.count ?? 0)) best = { count, line, at: first };
	}
	return best && { found: [...found], ...snippetAt(best.line, best.at, words) };
}

/** The words worth looking for in messages; none for a sentence. */
export function searchableWords(query: string): string[] {
	const words = messageWords(query);
	if (words.length > MOST_WORDS) return [];
	return words.filter((word) => word.length >= LEAST_LETTERS);
}
