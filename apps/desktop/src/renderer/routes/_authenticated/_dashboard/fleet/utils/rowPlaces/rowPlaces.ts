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
	/** For a row in the lanes, the lane rows on screen when it last was one. */
	around?: readonly string[];
	/** The user answered it since, so its row may have moved on, and a step goes on from where it was. */
	isAnswered?: boolean;
}

interface RowPlacesState {
	/** The rows each copy section has on screen, in order. */
	copies: Record<CopySection, readonly string[]>;
	/** The lanes' rows on screen, in order. */
	lanes: readonly string[];
	/** The sessions that wait on the user, as each section last had it. */
	asking: Record<RowSection, ReadonlySet<string>>;
	openId: string | null;
	/** When `openId` opened, or first had a row to scroll to. */
	openedAt: number;
	/** The row last clicked or stepped to, then the open session's while the first one's is still opening. */
	places: readonly RowPlace[];
	/** Null for a section that is folded or gone, which no longer holds a place. */
	setCopies: (
		section: CopySection,
		ids: readonly string[] | null,
		asking?: ReadonlySet<string>,
	) => void;
	setLanes: (ids: readonly string[], asking?: ReadonlySet<string>) => void;
	enter: (section: RowSection, id: string) => void;
	/** Drops the place of a session that didn't open. */
	failed: (id: string) => void;
	/** Drops the places of sessions that are neither open nor opening. One opened from outside the sidebar is on its row in Priority, if it has one. */
	opened: (id: string | null) => void;
}

const isSame = (left: readonly string[], right: readonly string[]) =>
	left.length === right.length && left.every((id, at) => id === right[at]);

const NONE: ReadonlySet<string> = new Set();
const isSameSet = (left: ReadonlySet<string>, right: ReadonlySet<string>) =>
	left.size === right.size && [...left].every((id) => right.has(id));

/** The places after `section` changed: each follows its row until the user answers it, and again once it asks. */
function follow(
	{ places, asking }: Pick<RowPlacesState, "places" | "asking">,
	section: RowSection,
	ids: readonly string[],
	nowAsking: ReadonlySet<string>,
): RowPlace[] {
	return places.map((place) => {
		if (place.section !== section) return place;
		const isAnswered =
			!nowAsking.has(place.id) &&
			(place.isAnswered === true || asking[section].has(place.id));
		if (isAnswered || !ids.includes(place.id)) return { ...place, isAnswered };
		return section === "lanes"
			? { ...place, isAnswered, around: ids }
			: { ...place, isAnswered, index: ids.indexOf(place.id) };
	});
}

/**
 * Which row of a session the user is on. One in Priority, Recent or Queue has its own
 * row in its project too, all marked open at once, and ⌘↑ and ⌘↓ go on from the
 * one the user used.
 */
export const useRowPlacesStore = create<RowPlacesState>()((set) => ({
	copies: { priority: [], recent: [], queue: [] },
	lanes: [],
	asking: { priority: NONE, recent: NONE, queue: NONE, lanes: NONE },
	openId: null,
	openedAt: 0,
	places: [],
	setCopies: (section, ids, asking = NONE) =>
		set((state) => {
			if (ids === null)
				return {
					copies: { ...state.copies, [section]: [] },
					places: state.places.filter((place) => place.section !== section),
				};
			if (
				isSame(state.copies[section], ids) &&
				isSameSet(state.asking[section], asking)
			)
				return state;
			return {
				copies: { ...state.copies, [section]: ids },
				asking: { ...state.asking, [section]: asking },
				places: follow(state, section, ids, asking),
			};
		}),
	setLanes: (ids, asking = NONE) =>
		set((state) =>
			isSame(state.lanes, ids) && isSameSet(state.asking.lanes, asking)
				? state
				: {
						lanes: ids,
						asking: { ...state.asking, lanes: asking },
						places: follow(state, "lanes", ids, asking),
					},
		),
	enter: (section, id) =>
		set((state) => ({
			places: [
				{
					section,
					id,
					index: section === "lanes" ? -1 : state.copies[section].indexOf(id),
					around: section === "lanes" ? state.lanes : undefined,
				},
				...state.places.filter(
					(place) => place.id !== id && place.id === state.openId,
				),
			],
		})),
	failed: (id) =>
		set((state) => ({
			places: state.places.filter(
				(place) => place.id !== id || id === state.openId,
			),
		})),
	opened: (id) =>
		set((state) => {
			const places = state.places.filter(
				(place, at) =>
					place.id === id || (at === 0 && place.id !== state.openId),
			);
			const index = id === null ? -1 : state.copies.priority.indexOf(id);
			if (id !== null && index >= 0 && !places.some((place) => place.id === id))
				places.push({ section: "priority", id, index });
			return { openId: id, openedAt: Date.now(), places };
		}),
}));

/** Tells ⌘↑ and ⌘↓ which rows a copy section has on screen, null while it's folded, and which sessions in it wait on the user. */
export function useCopyRows(
	section: CopySection,
	rows: readonly { id: string }[] | null,
	asking?: ReadonlySet<string>,
): void {
	const { setCopies } = useRowPlacesStore.getState();
	useLayoutEffect(() => {
		setCopies(section, rows?.map((row) => row.id) ?? null, asking);
	}, [section, rows, asking, setCopies]);
	// A layout effect too, so a sidebar that replaces this one reports after it.
	useLayoutEffect(() => () => setCopies(section, null), [section, setCopies]);
}
