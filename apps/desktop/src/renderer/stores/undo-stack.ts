import { create } from "zustand";

interface UndoEntry {
	id: string;
	undo: () => void;
	/** When the user did it. */
	at: number;
}

interface UndoStackState {
	entries: UndoEntry[];
	/** `at` is for something that took a while: when the user asked for it. */
	push: (entry: Omit<UndoEntry, "at"> & { at?: number }) => void;
	remove: (id: string) => void;
	undoLatest: () => void;
}

export const useUndoStack = create<UndoStackState>((set, get) => ({
	entries: [],
	push: (entry) =>
		set((state) => ({
			entries: [
				...state.entries.filter(({ id }) => id !== entry.id),
				{ ...entry, at: entry.at ?? Date.now() },
			],
		})),
	remove: (id) =>
		set((state) => ({
			entries: state.entries.filter((entry) => entry.id !== id),
		})),
	undoLatest: () => {
		const latest = get().entries.at(-1);
		if (!latest) return;
		get().remove(latest.id);
		latest.undo();
	},
}));
