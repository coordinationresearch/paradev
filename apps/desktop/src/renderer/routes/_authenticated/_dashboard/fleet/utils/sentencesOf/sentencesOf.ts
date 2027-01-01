const segmenter = new Intl.Segmenter("en", { granularity: "sentence" });

const count = (text: string, mark: RegExp) => text.match(mark)?.length ?? 0;
export const isInQuotes = (text: string) =>
	count(text, /"/g) % 2 === 1 || count(text, /“/g) > count(text, /”/g);

/** Sentences, with a mark inside quotes left where it is, even when the quotes end on it. */
export function sentencesOf(paragraph: string): string[] {
	// An odd mark is an inch mark, or never closes.
	const isPaired = !isInQuotes(paragraph);
	const sentences: string[] = [];
	let open = "";
	for (const { segment } of segmenter.segment(paragraph)) {
		open += segment;
		if (isPaired && isInQuotes(open)) continue;
		const before = sentences.at(-1);
		if (before && /["”]$/.test(before) && /^\p{Ll}/u.test(open)) {
			sentences[sentences.length - 1] = `${before} ${open.trim()}`;
		} else {
			sentences.push(open.trim());
		}
		open = "";
	}
	if (open.trim()) sentences.push(open.trim());
	return sentences;
}
