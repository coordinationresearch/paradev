import type { Stage } from "../queue";

export interface SaidLine {
	stage: Stage | null;
	/** The stage as the agent wrote it: "Quick", "Peek until 8:36". */
	opening: string;
	text: string;
}

const OPENING =
	/^(Grill|Quick|Review|Peek|Running|Scheduled|Done|Later|Parked|Standby)(\b.{0,48}?):\s+(.*)$/s;

/** The openings that aren't their stage's own word. */
const RENAMED: Partial<Record<string, Stage>> = {
	parked: "later",
	standby: "scheduled",
};

/** Markdown marks that would show as typed. */
export function plain(text: string): string {
	return text
		.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
		.replace(/\*\*|`/g, "")
		.trim();
}

/** The words start a sentence once the opening stands apart; "iPhone" keeps its case. */
export function capitalized(text: string): string {
	return text.replace(/^\p{Ll}(?=[\p{Ll}']*(?:[\s,;:.!?]|$))/u, (letter) =>
		letter.toUpperCase(),
	);
}

/** A reply's closing line, split at the stage opening the user's rules give it. */
export function saidLine(line: string): SaidLine {
	const text = plain(line);
	const match = OPENING.exec(text);
	if (!match?.[1] || !match[3]) return { stage: null, opening: "", text };
	const word = match[1].toLowerCase();
	return {
		stage: RENAMED[word] ?? (word as Stage),
		opening: `${match[1]}${match[2]}`,
		text: capitalized(match[3]),
	};
}
