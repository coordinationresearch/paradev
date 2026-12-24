import { create } from "zustand";
import { persist } from "zustand/middleware";

/** The localStorage key: the folders the user opened past their first rows. */
export const OPENED_FOLDERS_KEY = "fleet-opened-folders-v1";
/** Bound: the most recently opened folders kept; an older one shuts again. */
export const OPENED_FOLDERS_CAP = 40;

/**
 * `ids` with `id` opened (newest last, at most `OPENED_FOLDERS_CAP`) or shut.
 * A folder that goes away stays listed until newer ones push it out.
 */
export function toggleOpened(ids: readonly string[], id: string): string[] {
	if (ids.includes(id)) return ids.filter((entry) => entry !== id);
	return [...ids, id].slice(-OPENED_FOLDERS_CAP);
}

interface OpenedFoldersState {
	ids: string[];
	toggle: (sectionId: string) => void;
}

/**
 * Folders opened with "Show N more", remembered across restarts.
 */
export const useOpenedFoldersStore = create<OpenedFoldersState>()(
	persist(
		(set) => ({
			ids: [],
			toggle: (sectionId) =>
				set((state) => ({ ids: toggleOpened(state.ids, sectionId) })),
		}),
		{ name: OPENED_FOLDERS_KEY, version: 1 },
	),
);
