import { useLayoutEffect } from "react";
import { create } from "zustand";

/** The sections above the lanes, top to bottom. Each row in them is a copy. */
export const COPY_SECTIONS = ["priority", "recent", "queue"] as const;
export type CopySection = (typeof COPY_SECTIONS)[number];
/** `lanes` is where each session has its own row: pinned, projects, sessions. */
export type RowSection = CopySection | "lanes";

/** The folder a row in the lanes is in. */
export interface LaneFolder {
	/** Null in the Sessions section. */
	projectId: string | null;
	sectionId: string | null;
}

export interface RowPlace {
	section: RowSection;
	id: string;
	/** Where the row last was in a copy section, for a step after it has left. */
	index: number;
	/** For a row in the lanes, the lane rows on screen when it last was one. */
	around?: readonly string[];
	/** The folder it was in among them. */
	folder?: LaneFolder;
	/** The user answered it since, so its row may have moved on, and a step goes on from where it was. */
	isAnswered?: boolean;
}

export interface RowPlacesState {
	/** The rows each copy section has on screen, in order. */
	copies: Record<CopySection, readonly string[]>;
	/** The lanes' rows on screen, in order. */
	lanes: readonly string[];
	laneFolders: ReadonlyMap<string, LaneFolder>;
	/** The sessions that wait on the user, as each section last had it. */
	asking: Record<RowSection, ReadonlySet<string>>;
	/** When the user last wrote to each session, as Recent last had it. */
	wrote: Readonly<Record<string, number>>;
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
		wrote?: Readonly<Record<string, number>>,
	) => void;
	setLanes: (
		ids: readonly string[],
		asking?: ReadonlySet<string>,
		folders?: ReadonlyMap<string, LaneFolder>,
	) => void;
	enter: (section: RowSection, id: string) => void;
	/** Drops the place of a session that didn't open. */
	failed: (id: string) => void;
	/** Drops the places of sessions that are neither open nor opening. One opened from outside the sidebar is on its row in Priority, if it has one. */
	opened: (id: string | null) => void;
}

const isSame = (left: readonly string[], right: readonly string[]) =>
	left.length === right.length && left.every((id, at) => id === right[at]);

const NONE: ReadonlySet<string> = new Set();
const NO_FOLDERS: ReadonlyMap<string, LaneFolder> = new Map();
const isSameSet = (left: ReadonlySet<string>, right: ReadonlySet<string>) =>
	left.size === right.size && [...left].every((id) => right.has(id));

/**
 * The places after `section` changed: each follows its row until the user answers it,
 * and again once it asks. In Recent, which the user's message reorders before the
 * session's status changes, it stops following at that move: a row that only
 * came up as others closed has no newer message.
 */
function follow(
	{ places, asking, wrote }: RowPlacesState,
	section: RowSection,
	ids: readonly string[],
	nowAsking: ReadonlySet<string>,
	folders: ReadonlyMap<string, LaneFolder> = NO_FOLDERS,
	nowWrote = wrote,
): RowPlace[] {
	const isMovedByMessage = ({ id, index }: RowPlace) =>
		ids.includes(id) &&
		ids.indexOf(id) < index &&
		(nowWrote[id] ?? 0) > (wrote[id] ?? 0);
	return places.map((place) => {
		if (place.section !== section) return place;
		const isAnswered =
			section === "recent"
				? place.isAnswered === true || isMovedByMessage(place)
				: !nowAsking.has(place.id) &&
					(place.isAnswered === true || asking[section].has(place.id));
		if (isAnswered || !ids.includes(place.id)) return { ...place, isAnswered };
		return section === "lanes"
			? { ...place, isAnswered, around: ids, folder: folders.get(place.id) }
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
	laneFolders: NO_FOLDERS,
	asking: { priority: NONE, recent: NONE, queue: NONE, lanes: NONE },
	wrote: {},
	openId: null,
	openedAt: 0,
	places: [],
	setCopies: (section, ids, asking = NONE, wrote) =>
		set((state) => {
			if (ids === null)
				return {
					copies: { ...state.copies, [section]: [] },
					places: state.places.filter((place) => place.section !== section),
				};
			const nowWrote = wrote ?? state.wrote;
			const isSameRows = isSame(state.copies[section], ids);
			if (
				isSameRows &&
				isSameSet(state.asking[section], asking) &&
				nowWrote === state.wrote
			)
				return state;
			return {
				copies: isSameRows ? state.copies : { ...state.copies, [section]: ids },
				asking: { ...state.asking, [section]: asking },
				wrote: nowWrote,
				places: follow(state, section, ids, asking, undefined, nowWrote),
			};
		}),
	setLanes: (ids, asking = NONE, folders = NO_FOLDERS) =>
		set((state) =>
			isSame(state.lanes, ids) &&
			isSameSet(state.asking.lanes, asking) &&
			state.laneFolders === folders
				? state
				: {
						lanes: ids,
						laneFolders: folders,
						asking: { ...state.asking, lanes: asking },
						places: follow(state, "lanes", ids, asking, folders),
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
					folder: section === "lanes" ? state.laneFolders.get(id) : undefined,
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

/** Tells ⌘↑ and ⌘↓ which rows a copy section has on screen, null while it's folded, which sessions in it wait on the user, and for Recent when the user wrote to each. */
export function useCopyRows(
	section: CopySection,
	rows: readonly { id: string }[] | null,
	asking?: ReadonlySet<string>,
	wrote?: Readonly<Record<string, number>>,
): void {
	const { setCopies } = useRowPlacesStore.getState();
	useLayoutEffect(() => {
		setCopies(section, rows?.map((row) => row.id) ?? null, asking, wrote);
	}, [section, rows, asking, wrote, setCopies]);
	// A layout effect too, so a sidebar that replaces this one reports after it.
	useLayoutEffect(() => () => setCopies(section, null), [section, setCopies]);
}
