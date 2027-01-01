const CHARACTERS = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u;

/** The emoji a name starts with, when it has one, and the rest. */
export function splitEmoji(name: string): {
	emoji: string | undefined;
	title: string;
} {
	const [first] = CHARACTERS.segment(name);
	if (!first || !EMOJI.test(first.segment))
		return { emoji: undefined, title: name };
	return {
		emoji: first.segment,
		title: name.slice(first.segment.length).trimStart(),
	};
}
