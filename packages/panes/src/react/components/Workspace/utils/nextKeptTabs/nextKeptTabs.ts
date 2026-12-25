export interface KeptTabEntry {
	tabId: string;
	/** Rises at each showing. 0 for a tab mounted before its first. */
	shownAt: number;
}

/**
 * The tabs that stay mounted, in the order they were first kept: the active
 * tab and the `maxHidden` most recently shown others. `preloadTabIds` take the
 * room those leave, first come first. Returns `previous` unchanged when nothing
 * moved, so it can feed a state setter directly.
 */
export function nextKeptTabs({
	previous,
	activeTabId,
	isKeepable,
	maxHidden,
	preloadTabIds = [],
}: {
	previous: readonly KeptTabEntry[];
	activeTabId: string | null;
	isKeepable: (tabId: string) => boolean;
	maxHidden: number;
	preloadTabIds?: readonly string[];
}): readonly KeptTabEntry[] {
	let next = previous.filter((kept) => isKeepable(kept.tabId));

	if (activeTabId !== null && isKeepable(activeTabId)) {
		const latest = next.reduce((max, kept) => Math.max(max, kept.shownAt), 0);
		const current = next.find((kept) => kept.tabId === activeTabId);
		if (!current) {
			next = [...next, { tabId: activeTabId, shownAt: latest + 1 }];
		} else if (current.shownAt !== latest) {
			next = next.map((kept) =>
				kept === current ? { tabId: activeTabId, shownAt: latest + 1 } : kept,
			);
		}
	}

	const hidden = next.filter((kept) => kept.tabId !== activeTabId);
	if (hidden.length > maxHidden) {
		const evicted = new Set(
			[...hidden]
				.sort((a, b) => a.shownAt - b.shownAt)
				.slice(0, hidden.length - Math.max(0, maxHidden))
				.map((kept) => kept.tabId),
		);
		next = next.filter((kept) => !evicted.has(kept.tabId));
	}

	const isShown = (kept: KeptTabEntry) => kept.shownAt > 0;
	const shown = next.filter(isShown);
	const room =
		maxHidden - shown.filter((kept) => kept.tabId !== activeTabId).length;
	const preload = preloadTabIds
		.filter(
			(tabId) =>
				isKeepable(tabId) && !shown.some((kept) => kept.tabId === tabId),
		)
		.slice(0, Math.max(0, room));
	next = next.filter((kept) => isShown(kept) || preload.includes(kept.tabId));
	for (const tabId of preload) {
		if (!next.some((kept) => kept.tabId === tabId)) {
			next = [...next, { tabId, shownAt: 0 }];
		}
	}

	return sameKeptTabs(previous, next) ? previous : next;
}

function sameKeptTabs(
	a: readonly KeptTabEntry[],
	b: readonly KeptTabEntry[],
): boolean {
	return (
		a.length === b.length &&
		a.every(
			(kept, i) => kept.tabId === b[i]?.tabId && kept.shownAt === b[i]?.shownAt,
		)
	);
}
