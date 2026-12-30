import { create } from "zustand";
import { persist } from "zustand/middleware";

const MAX_PAGES = 500;

interface SeenPagesState {
	/** By page, the newest version the user has had on screen; the last one noted is last. */
	seen: Record<string, number>;
	note: (page: string, revision: number) => void;
}

/** Which version of each private page the user last looked at, on this Mac. */
export const seenPages = create<SeenPagesState>()(
	persist(
		(set) => ({
			seen: {},
			note: (page, revision) =>
				set((state) => {
					const { [page]: before, ...others } = state.seen;
					if (before !== undefined && before >= revision) return state;
					const kept = Object.entries(others).slice(-(MAX_PAGES - 1));
					return { seen: { ...Object.fromEntries(kept), [page]: revision } };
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
