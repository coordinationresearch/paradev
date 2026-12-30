interface Dated {
	latest: number | null;
	updatedAt?: string | null;
}

/** What is known of a page from two places: the one that has the later version, if it says when. */
export function newerOf<A extends Dated, B extends Dated>(
	a: A | null | undefined,
	b: B | null | undefined,
): A | B | null {
	if (!a || !b) return a ?? b ?? null;
	const [older, newer] = (b.latest ?? 0) > (a.latest ?? 0) ? [a, b] : [b, a];
	return newer.updatedAt ? newer : older;
}
