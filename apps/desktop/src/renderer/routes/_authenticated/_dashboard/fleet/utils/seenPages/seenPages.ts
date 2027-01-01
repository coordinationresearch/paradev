import { create } from "zustand";
import { persist } from "zustand/middleware";

const MAX_PAGES = 500;

export interface SeenPublish {
	publish: string;
	/** Epoch ms. */
	at: number;
}

interface SeenPagesState {
	/** By page, the newest version the user has had on screen; the last one noted is last. */
	seen: Record<string, number>;
	/** By page, the publish the user has had on screen that had no number then. */
	queued: Record<string, SeenPublish>;
	note: (page: string, revision: number) => void;
	noteQueued: (page: string, publish: string) => void;
}

const withNewest = <T>(
	entries: Record<string, T>,
	page: string,
	value: T,
): Record<string, T> => {
	const { [page]: _, ...others } = entries;
	const kept = Object.entries(others).slice(-(MAX_PAGES - 1));
	return { ...Object.fromEntries(kept), [page]: value };
};

/** Which version of each private page the user last looked at, on this Mac. */
export const seenPages = create<SeenPagesState>()(
	persist(
		(set) => ({
			seen: {},
			queued: {},
			note: (page, revision) =>
				set((state) => {
					const { [page]: wasQueued, ...queued } = state.queued;
					const before = state.seen[page];
					const isNewer = before === undefined || revision > before;
					if (!isNewer && !wasQueued) return state;
					return {
						queued,
						...(isNewer && { seen: withNewest(state.seen, page, revision) }),
					};
				}),
			noteQueued: (page, publish) =>
				set((state) => {
					if (state.queued[page]?.publish === publish) return state;
					const now = { publish, at: Date.now() };
					return { queued: withNewest(state.queued, page, now) };
				}),
		}),
		{ name: "fleet-seen-pages-v1", version: 1 },
	),
);

/** A page from before this was kept counts as seen at the version its tab was left on. */
export const seenRevision = (
	seen: Record<string, number>,
	page: string,
	tabRevision: number | undefined,
): number => seen[page] ?? tabRevision ?? 0;

/** Before a new version takes the tab's place: the tab's old version is what the user saw. */
export function noteUnseen(
	page: string,
	tabRevision: number | undefined,
): void {
	const { seen, note } = seenPages.getState();
	if (seen[page] === undefined) note(page, tabRevision ?? 0);
}
