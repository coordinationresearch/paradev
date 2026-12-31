import { capitalized } from "../saidLine";
import { isInQuotes, sentencesOf } from "../sentencesOf";

export interface ReplyPurpose {
	/** What the user asked for, still Markdown. "" when the reply doesn't open with it. */
	purpose: string;
	/** The reply without it. */
	rest: string;
}

const PURPOSE =
	/^ {0,3}(?:\*\*|__|#+ )?What this session is for(?::(?:\*\*|__)?|(?:\*\*|__):)\s*/i;
const LINES_IT_OPENS_IN = 3;
const HEADING = /^\s*#/;
/** Makes a heading of the line above it. */
const UNDERLINE = /^\s*(?:-+|=+)\s*$/;
const FENCE = /^\s*(?:```|~~~)/;
/** Ends the paragraph above it. */
const NEW_BLOCK = /^\s*(?:$|[-*+•]\s|\d+[.)]\s|#+\s|>|\||```|~~~)/;
const ENDS_A_SENTENCE = /[.!?]["”')*_`\]]*$/;

const count = (text: string, mark: RegExp) => text.match(mark)?.length ?? 0;

/** Two of them break the line in Markdown. */
const spacesAtTheEnd = (text: string) => text.slice(text.trimEnd().length);

/** Every mark that opens in these words closes in them. */
function isWhole(markdown: string): boolean {
	const text = markdown.replace(/`[^`]*`/g, "");
	const single = text.replaceAll("**", "");
	return (
		!text.includes("`") &&
		count(text, /\*\*/g) % 2 === 0 &&
		count(single, /\*/g) % 2 === 0 &&
		count(text, /~~/g) % 2 === 0 &&
		count(text, /“/g) === count(text, /”/g) &&
		count(text, /\[/g) === count(text, /\]/g) &&
		// A reference link's address stays in the reply.
		!/\](?!\()/.test(text) &&
		count(text, /\(/g) === count(text, /\)/g) &&
		count(text, /(?:^|\W)_/g) === count(text, /_(?:\W|$)/g)
	);
}

/** Takes the sentence on what a session is for out of the reply that opens with it. */
export function replyPurpose(reply: string): ReplyPurpose {
	const none = { purpose: "", rest: reply };
	const lines = reply.split(/\r?\n/);
	const opening = lines
		.flatMap((line, at) => (line.trim() ? [at] : []))
		.slice(0, LINES_IT_OPENS_IN);
	const at = opening.find((line) => PURPOSE.test(lines[line] ?? ""));
	if (at === undefined || lines.slice(0, at).some((line) => FENCE.test(line)))
		return none;
	let words = (lines[at] ?? "").replace(PURPOSE, "");
	let next = at + 1;
	while (
		words &&
		!HEADING.test(lines[at] ?? "") &&
		(isInQuotes(words) ||
			(!ENDS_A_SENTENCE.test(words.trimEnd()) &&
				sentencesOf(words).length === 1)) &&
		!NEW_BLOCK.test(lines[next] ?? "") &&
		!UNDERLINE.test(lines[next] ?? "")
	) {
		words = `${words.trimEnd()} ${lines[next]?.trimStart()}`;
		next += 1;
	}
	const [first, ...left] = sentencesOf(words);
	if (!first || !isWhole(first) || UNDERLINE.test(lines[next] ?? ""))
		return none;
	const others =
		left.join(" ") + (left.length > 0 ? spacesAtTheEnd(words) : "");
	return {
		purpose: capitalized(first),
		rest: [...lines.slice(0, at), others, ...lines.slice(next)]
			.join("\n")
			.replace(/^(?:[^\S\n]*\n)+/, "")
			.trimEnd(),
	};
}
