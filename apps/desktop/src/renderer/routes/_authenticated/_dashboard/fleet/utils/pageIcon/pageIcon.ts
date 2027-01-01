import { splitEmoji } from "../splitEmoji";

const PLAIN = "📄";
/** On a tab it reads as a broken page, and the red dot says what waits on the user. */
const QUESTION = /^[❓❔]/u;
const BY_WORD: readonly (readonly [RegExp, string])[] = [
	[/\bverify\b/i, "✅"],
	[/\b(plan|roadmap)\b/i, "🗺️"],
	[/\b(mock|mockup|look|preview)\b/i, "🎨"],
];

/** The emoji a page's title starts with, or one for the kind of page its title names. */
export function pageIcon(title: string | undefined): string {
	if (!title) return PLAIN;
	const { emoji } = splitEmoji(title);
	if (emoji) return QUESTION.test(emoji) ? PLAIN : emoji;
	return BY_WORD.find(([word]) => word.test(title.trim()))?.[1] ?? PLAIN;
}

/** A page's title without the emoji its icon shows. */
export function pageName(title: string): string {
	return splitEmoji(title).title || title;
}
