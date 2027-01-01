import { Children, type ReactNode } from "react";

const LONGEST = 24;

/** A name before its last word, and that word, for what must stay on one line with it. */
export function splitLastWord(words: ReactNode): [ReactNode, string] {
	const nodes = Children.toArray(words);
	const last = nodes.at(-1);
	if (typeof last !== "string") return [words, ""];
	const word = last.slice(last.search(/\S+$/));
	if (!/^\S+$/.test(word) || word.length > LONGEST) return [words, ""];
	return [[...nodes.slice(0, -1), last.slice(0, -word.length)], word];
}
