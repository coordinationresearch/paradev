import type { Stage } from "../queue";
import { saidLine } from "../saidLine";

export interface ClosingLine {
	stage: Stage;
	/** "until 2:10, done ~3:30" of a reply that says when. */
	until: string;
	/** The line's words after its stage, still Markdown. */
	words: string;
	/** The reply without the line. */
	above: string;
}

const STAGE_WORD =
	/^(\*\*|__|`)?(?:Grill|Quick|Review|Peek|Running|Scheduled|Done|Later|Parked)(?:\s+until\b[^:\n]{0,48}?(?::\d\d[^:\n]{0,48}?)*)?(\*\*|__|`)?:(\*\*|__|`)?\s+/;
const FENCE = /^\s*```/gm;

/** A finished reply's last line, when it opens with a stage. */
export function closingLine(reply: string): ClosingLine | null {
	const text = reply.trimEnd();
	const at = text.lastIndexOf("\n") + 1;
	const line = text.slice(at);
	const { stage, opening } = saidLine(line);
	const mark = STAGE_WORD.exec(line);
	if (!stage || !mark) return null;
	const isInCode = (text.slice(0, at).match(FENCE)?.length ?? 0) % 2 === 1;
	if (isInCode) return null;
	let words = line.slice(mark[0].length);
	// "**Review: the page**" is bold to its end, so its closing mark goes too.
	if (mark[1] && !mark[2] && !mark[3] && words.endsWith(mark[1]))
		words = words.slice(0, -mark[1].length);
	return {
		stage,
		until: opening.replace(/^\w+\s*/, ""),
		words: words.replace(/^\p{Ll}(?=[\p{Ll}']*(?:[\s,;:.!?]|$))/u, (letter) =>
			letter.toUpperCase(),
		),
		above: text.slice(0, at).trimEnd(),
	};
}
