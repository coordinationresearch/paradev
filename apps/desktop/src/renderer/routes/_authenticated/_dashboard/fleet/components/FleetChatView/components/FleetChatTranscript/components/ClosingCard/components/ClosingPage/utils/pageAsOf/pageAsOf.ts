import {
	type MentionedPage,
	namedPage,
	pointsAtAPage,
} from "../../../../../../../../../../utils/mentionedPage";

/**
 * The page a line sent the user to when it was written: the one it names, else the
 * newest of that moment where it points at one. A line that says neither, since
 * the card shows the page by itself, means the newest its turn put up. `versionsOf` has when a page's versions went up, asked
 * only for one that changed since, and undefined while that isn't known: then
 * the answer can be undefined too.
 */
export function pageAsOf(
	line: string,
	pages: readonly MentionedPage[],
	startedAt: number,
	writtenAt: number,
	versionsOf: (page: MentionedPage) => readonly number[] | undefined,
): MentionedPage | null | undefined {
	const upThen = new Map<MentionedPage, number>();
	const unknown: MentionedPage[] = [];
	for (const page of pages) {
		const versions = page.at > writtenAt ? versionsOf(page) : [page.at];
		if (!versions) unknown.push(page);
		const at = versions?.filter((at) => at <= writtenAt) ?? [];
		if (at.length > 0) upThen.set(page, Math.max(...at));
	}
	const named = namedPage(line, [...upThen.keys()]);
	if (named) return named;
	if (unknown.length > 0) return undefined;
	const since = pointsAtAPage(line) ? 0 : startedAt;
	const [newest] = [...upThen]
		.filter(([, at]) => at >= since)
		.sort(([, a], [, b]) => b - a);
	return newest?.[0] ?? null;
}
