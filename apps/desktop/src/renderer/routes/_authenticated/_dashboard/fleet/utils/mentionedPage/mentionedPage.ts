import type { PageSource } from "../tileViews";

export interface MentionedPage {
	title: string;
	source: PageSource;
	/** When its newest version went up. */
	at: number;
	/** When its first went up, where the list says. */
	madeAt?: number;
}

const POINTS_AT_A_PAGE = /\b(?:page|sidebar|beside th)/i;

const newestFirst = (pages: readonly MentionedPage[]) =>
	[...pages].sort((a, b) => b.at - a.at);

/** The page a line has the title of. */
export function namedPage(
	line: string,
	pages: readonly MentionedPage[],
): MentionedPage | null {
	const words = line.toLowerCase();
	return (
		newestFirst(pages).find(
			({ title }) => title && words.includes(title.toLowerCase()),
		) ?? null
	);
}

/** Whether a line sends the user to a page, by name or not. */
export const pointsAtAPage = (line: string) => POINTS_AT_A_PAGE.test(line);

/** The page a reply's line sends the user to: the one it names, else the newest where it points at one. */
export function mentionedPage(
	line: string,
	pages: readonly MentionedPage[],
): MentionedPage | null {
	const named = namedPage(line, pages);
	if (named) return named;
	return pointsAtAPage(line) ? (newestFirst(pages)[0] ?? null) : null;
}
