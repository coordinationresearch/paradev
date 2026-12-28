const CHARACTERS = new Intl.Segmenter(undefined, { granularity: "grapheme" });
const EMOJI = /[\p{Extended_Pictographic}\p{Regional_Indicator}]/u;

/** A folder's name as its leading emoji, when it has one, and the rest. */
export function splitFolderEmoji(name: string): {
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
