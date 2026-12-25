import { useLayoutEffect } from "react";
import { create } from "zustand";

/** The sections above the lanes, top to bottom. Each row in them is a copy. */
export const COPY_SECTIONS = ["priority", "recent", "queue"] as const;
export type CopySection = (typeof COPY_SECTIONS)[number];
/** `lanes` is where each session has its own row: pinned, projects, sessions. */
export type RowSection = CopySection | "lanes";

export interface RowPlace {
	section: RowSection;
	id: string;
	/** Where the row last was in a copy section, for a step after it has left. */
	index: number;
}

interface RowPlacesState {
	/** The rows each copy section has on screen, in order. */
	copies: Record<CopySection, readonly string[]>;
	openId: string | null;
	/** The row last clicked or stepped to, then the open session's while the first one's is still opening. */
	places: readonly RowPlace[];
	/** Whether the newest came from a step. */
	isStep: boolean;
	/** Null for a section that is folded or gone, which no longer holds a place. */
	setCopies: (section: CopySection, ids: readonly string[] | null) => void;
	enter: (section: RowSection, id: string, isStep?: boolean) => void;
	/** Drops the place of a session that didn't open. */
	failed: (id: string) => void;
	/** Drops the places of sessions that are neither open nor opening. */
	opened: (id: string | null) => void;
}

/**
 * Which row of a session the user is on. One in Priority, Recent or Queue has its own
 * row in its project too, all marked open at once, and ⌘↑ and ⌘↓ go on from the
 * one the user used.
 */
export const useRowPlacesStore = create<RowPlacesState>()((set) => ({
	copies: { priority: [], recent: [], queue: [] },
	openId: null,
	places: [],
	isStep: false,
	setCopies: (section, ids) =>
		set((state) => {
			if (ids === null)
				return {
					copies: { ...state.copies, [section]: [] },
					places: state.places.filter((place) => place.section !== section),
				};
			const before = state.copies[section];
			if (
				before.length === ids.length &&
				before.every((id, at) => id === ids[at])
			)
				return state;
			return {
				copies: { ...state.copies, [section]: ids },
				places: state.places.map((place) =>
					place.section === section && ids.includes(place.id)
						? { ...place, index: ids.indexOf(place.id) }
						: place,
				),
			};
		}),
	enter: (section, id, isStep = false) =>
		set((state) => ({
			places: [
				{
					section,
					id,
					index: section === "lanes" ? -1 : state.copies[section].indexOf(id),
				},
				...state.places.filter(
					(place) => place.id !== id && place.id === state.openId,
				),
			],
			isStep,
		})),
	failed: (id) =>
		set((state) => ({
			places: state.places.filter(
				(place) => place.id !== id || id === state.openId,
			),
			isStep: state.isStep && state.places[0]?.id !== id,
		})),
	opened: (id) =>
		set((state) => ({
			openId: id,
			places: state.places.filter(
				(place, at) =>
					place.id === id || (at === 0 && place.id !== state.openId),
			),
		})),
}));

/** Tells ⌘↑ and ⌘↓ which rows a copy section has on screen: null while it's folded. */
export function useCopyRows(
	section: CopySection,
	rows: readonly { id: string }[] | null,
): void {
	const { setCopies } = useRowPlacesStore.getState();
	useLayoutEffect(() => {
		setCopies(section, rows?.map((row) => row.id) ?? null);
	}, [section, rows, setCopies]);
	// A layout effect too, so a sidebar that replaces this one reports after it.
	useLayoutEffect(() => () => setCopies(section, null), [section, setCopies]);
}
