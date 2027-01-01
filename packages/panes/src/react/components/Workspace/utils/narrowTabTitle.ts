const words = (title: string) => title.trim().split(/\s+/);

/** How many leading words `title` shares with the title nearest to it. */
export function sharedLead(title: string, others: string[]): number {
	const own = words(title);
	let most = 0;
	for (const other of others) {
		const theirs = words(other);
		let n = 0;
		while (n < own.length && own[n] === theirs[n]) n++;
		// A title that is all shared words has nothing else to show.
		if (n < own.length) most = Math.max(most, n);
	}
	return most;
}

/**
 * What a narrow tab shows: the title without the leading words another tab
 * has too, so "Fleet roadmap" and "Fleet (release)" read "roadmap" and "release".
 */
export function narrowTabTitle(title: string, lead: number): string {
	if (lead === 0) return title;
	const rest = words(title).slice(lead).join(" ");
	const inBrackets = /^\(([^()]*)\)$/.exec(rest)?.[1];
	return inBrackets || rest.replace(/^[^\p{L}\p{N}(]+/u, "") || title;
}
