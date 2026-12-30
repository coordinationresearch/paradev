import type { FleetSaid } from "shared/types/fleet-said";
import { plain } from "../saidLine";

export interface SessionRecap {
	/** What the user asked, in the reply's words. "" when the reply doesn't say. */
	asked: string;
	/** How it turned out. "" when the reply doesn't say. */
	result: string;
}

const PURPOSE = /^\W*What this session is for:\W*?\s*/i;
/** A list, a heading or a line that leads into one: the detail, not the outcome. */
const DETAIL =
	/^\s*(?:[•*-]\s|\d+[.)]\s|#|\||```|❓|➡️|\*\*[^*]+\*\*:?\s*$)|:\s*$/;
/** More of what the user asked, or how it was read. */
const NOT_A_RESULT = /^(?:You|Then you|I read)\b/;

const segmenter = new Intl.Segmenter("en", { granularity: "sentence" });

/** Sentences, with a mark inside quotes left where it is, even when the quotes end on it. */
function sentencesOf(paragraph: string): string[] {
	const sentences: string[] = [];
	let open = "";
	for (const { segment } of segmenter.segment(plain(paragraph))) {
		open += segment;
		if ((open.match(/"/g)?.length ?? 0) % 2 === 1) continue;
		const before = sentences.at(-1);
		if (before?.endsWith('"') && /^\p{Ll}/u.test(open)) {
			sentences[sentences.length - 1] = `${before} ${open.trim()}`;
		} else {
			sentences.push(open.trim());
		}
		open = "";
	}
	if (open.trim()) sentences.push(open.trim());
	return sentences;
}

/** What a finished reply opens with: what the user asked, then how it turned out. */
export function sessionRecap(said: FleetSaid | null): SessionRecap {
	const none = { asked: "", result: "" };
	if (said?.kind !== "stop" || !said.above) return none;
	const paragraphs = said.above.split("\n").filter((line) => line.trim());
	const at = paragraphs.findIndex((paragraph) => PURPOSE.test(paragraph));
	const purpose = paragraphs[at];
	if (!purpose) return none;
	const [asked = "", ...rest] = sentencesOf(purpose.replace(PURPOSE, ""));
	const next = paragraphs[at + 1];
	const after = next && !DETAIL.test(next) ? sentencesOf(next).slice(0, 1) : [];
	return {
		asked: asked.replace(/^\p{Ll}/u, (letter) => letter.toUpperCase()),
		result: [...after, ...rest].find((line) => !NOT_A_RESULT.test(line)) ?? "",
	};
}
