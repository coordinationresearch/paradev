import { Children, type ReactNode } from "react";
import { readName } from "../../../../utils/queue";
import { textOf } from "../../../../utils/textOf";

/** An agent's words for a session, without a stage or time from when it wrote them. */
export function liveWords(words: ReactNode): ReactNode {
	const text = textOf(words);
	const { title, stage, tag } = readName(text);
	// "Standup 10:30": only after a stage is a bare clock time the hook's.
	if (title === text || (!stage && /^\d/.test(tag))) return words;
	const start = text.lastIndexOf(title);
	const end = text.length - start - title.length;
	const nodes = Children.toArray(words);
	const first = nodes[0];
	if (start > 0) {
		if (typeof first !== "string" || first.length < start) return title;
		nodes[0] = first.slice(start);
	}
	const last = nodes.at(-1);
	if (end > 0) {
		if (typeof last !== "string" || last.length < end) return title;
		nodes[nodes.length - 1] = last.slice(0, last.length - end);
	}
	return nodes;
}
