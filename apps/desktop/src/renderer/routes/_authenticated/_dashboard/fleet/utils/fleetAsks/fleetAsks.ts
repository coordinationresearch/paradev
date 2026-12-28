import type { FleetAsk } from "main/lib/fleet-asks";
import { pressesReturn } from "renderer/lib/terminal/terminal-typed-keys";
import { create } from "zustand";

/** Text typed this recently and not sent may be a draft: a new question waits, and the keys are the user's. */
const DRAFT_MS = 2 * 60_000;

const ESC = "\x1b";
const SEQUENCES = new RegExp(
	`${ESC}\\[[\\d;:?<>]*[A-Za-z~]|${ESC}O[A-Za-z]|${ESC}[^\\r]`,
	"g",
);
const ATTACH_IMAGE = "\x16";
const TEXT = new RegExp(
	`[${ATTACH_IMAGE}\\x20-\\x7e\\u0080-\\uffff]|${ESC}\\r`,
);

/** One terminal, on whichever Mac it runs. */
export function askPlace(
	hostId: string,
	workspace: string,
	terminal: string,
): string {
	return `${hostId}|${workspace}|${terminal}`;
}

const placeOf = ({ hostId, workspace, terminal }: FleetAsk) =>
	askPlace(hostId, workspace, terminal);
const wordsOf = ({ ask, recommendation }: FleetAsk) =>
	`${ask}\n${recommendation}`;

/** A question on the board, with a name that stays when a repainted screen gives it a new id. */
export interface FleetQuestion extends FleetAsk {
	key: string;
}

/** The question last listed at a place. */
interface Known {
	id: string;
	key: string;
	/** Null once it has left the board: the same words under a new id are another question. */
	words: string | null;
}

/** What a press at a place sends: the recommendation, or the suggested answer in that place. */
export const TAKE = 0;

/** The answer a press sends. */
export interface FleetPick {
	/** `TAKE`, or the suggested answer's place. */
	n: number;
	/** The suggested answers it's one of. Null for the recommendation. */
	set: string | null;
	text: string;
	/** The user had it open for editing, so the words are the user's. */
	edited: boolean;
}

/** An answer on its way. */
export interface FleetSend {
	ask: FleetQuestion;
	pick: FleetPick;
	/** The answers whose keys the strip had at that press. */
	offered: readonly number[];
}

/** An answer that wasn't sent, or may not have been. */
export interface FleetMiss {
	ask: FleetQuestion;
	pick: FleetPick;
	why: string | null;
	/** It may have arrived, so it's never offered again. */
	uncertain: boolean;
}

export type FleetSendResult =
	| { isSent: true }
	| { isSent: false; why: string | null; uncertain: boolean };

/** A suggested answer the user has open for editing. */
export interface FleetEdit {
	ask: FleetQuestion;
	set: string;
	n: number;
	text: string;
}

interface FleetAsksState {
	asks: ReadonlyMap<string, FleetQuestion>;
	known: ReadonlyMap<string, Known>;
	/** The keys of the questions answered, maybe answered, or typed over. */
	settled: ReadonlySet<string>;
	/** The answer on its way at a place. No question shows there until that ends. */
	sending: ReadonlyMap<string, FleetSend>;
	/** The last answer at a place that didn't surely go. */
	missed: ReadonlyMap<string, FleetMiss>;
	/** It stays open when its question leaves the board, so no words of the user's go with it. */
	editing: ReadonlyMap<string, FleetEdit>;
	/** The user's words for each suggested answer the user has opened, by `wordsKey`. */
	written: ReadonlyMap<string, string>;
	/** When text was last typed at a place and not sent. */
	drafts: ReadonlyMap<string, number>;
	setAsks: (asks: readonly FleetAsk[], now?: number) => void;
	/** Keys or a paste went to the terminal there. */
	typed: (place: string, data: string, now?: number) => void;
	/** Forgets the drafts that have grown old. */
	endDrafts: (now?: number) => void;
	/**
	 * The app is about to write the user's answer to this terminal. The function it
	 * returns, called once that's sent, hides the question listed now, not a later one.
	 */
	answering: (workspace: string, terminal: string) => () => void;
	/** Opens a suggested answer in place of the rows, with the user's words when the user had begun. */
	edit: (edit: FleetEdit) => void;
	/** What the open answer says now. */
	write: (place: string, text: string) => void;
	endEdit: (place: string) => void;
	/** The question to answer, or null while an answer is on its way there. */
	startSend: (
		place: string,
		pick: FleetPick,
		offered?: readonly number[],
	) => FleetQuestion | null;
	endSend: (ask: FleetQuestion, result: FleetSendResult) => void;
	/** Takes the word on the last answer away. */
	dismiss: (place: string) => void;
}

/** One suggested answer to one question. */
export function wordsKey(
	{ key }: FleetQuestion,
	{ set, n }: { set: string | null; n: number },
): string {
	return `${key}|${set}|${n}`;
}

/** The question whose strip shows at a place. A new one waits for the draft the user has begun. */
export function shownAsk(
	state: Pick<
		FleetAsksState,
		"asks" | "settled" | "sending" | "missed" | "drafts"
	>,
	place: string | null,
): FleetQuestion | null {
	if (place === null || state.sending.has(place)) return null;
	const ask = openAsk(state, place);
	// One the user pressed came before the draft.
	const isPressed = ask?.key === state.missed.get(place)?.ask.key;
	return state.drafts.has(place) && !isPressed ? null : ask;
}

/** The question listed at a place that the user hasn't answered or typed over. */
function openAsk(
	{ asks, settled }: Pick<FleetAsksState, "asks" | "settled">,
	place: string,
): FleetQuestion | null {
	const ask = asks.get(place);
	return ask && !settled.has(ask.key) ? ask : null;
}

function freshDrafts(
	drafts: FleetAsksState["drafts"],
	now: number,
): FleetAsksState["drafts"] {
	return new Map([...drafts].filter(([, at]) => now - at < DRAFT_MS));
}

function without<T>(
	places: ReadonlyMap<string, T>,
	place: string,
): ReadonlyMap<string, T> {
	if (!places.has(place)) return places;
	const rest = new Map(places);
	rest.delete(place);
	return rest;
}

/** Whether the place has moved on to another question since that answer. */
function isAnother({ asks }: FleetAsksState, { ask }: FleetMiss): boolean {
	const listed = asks.get(placeOf(ask));
	return listed !== undefined && listed.key !== ask.key;
}

const settle = ({ settled }: FleetAsksState, ask: FleetQuestion) =>
	new Set(settled).add(ask.key);

/** The open questions Take can answer, by place, and what was done about each here. */
export const useFleetAsksStore = create<FleetAsksState>((set, get) => ({
	asks: new Map(),
	known: new Map(),
	settled: new Set(),
	sending: new Map(),
	missed: new Map(),
	editing: new Map(),
	written: new Map(),
	drafts: new Map(),
	setAsks: (list, now = Date.now()) => {
		set((state) => {
			const asks = new Map<string, FleetQuestion>();
			const known = new Map(state.known);
			for (const ask of list) {
				const place = placeOf(ask);
				const words = wordsOf(ask);
				const last = known.get(place);
				const isSame = last?.id === ask.id || last?.words === words;
				const next =
					last && isSame ? last : { key: `${place}|${ask.id}`, words };
				known.set(place, {
					id: ask.id,
					key: next.key,
					words: next.words && words,
				});
				asks.set(place, { ...ask, key: next.key });
			}
			for (const [place, last] of known) {
				if (!asks.has(place)) known.set(place, { ...last, words: null });
			}
			return { asks, known, drafts: freshDrafts(state.drafts, now) };
		});
	},
	endDrafts: (now = Date.now()) =>
		set((state) => ({ drafts: freshDrafts(state.drafts, now) })),
	typed: (place, data, now = Date.now()) =>
		set((state) => {
			const isSent = pressesReturn(data);
			const isText = isSent || TEXT.test(data.replace(SEQUENCES, ""));
			const miss = state.missed.get(place);
			const pressed = state.sending.get(place) ?? miss;
			const isDraft = state.sending.has(place) || state.drafts.has(place);
			const listed = isText ? openAsk(state, place) : shownAsk(state, place);
			// Only Return answers a question whose own answer is on its way, or came
			// back while the user was typing.
			const isKept = !isSent && isDraft && listed?.key === pressed?.ask.key;
			const ask = isKept ? null : listed;
			const isMissKept = miss?.uncertain
				? !(isSent && isAnother(state, miss))
				: !isSent && isDraft;
			const changed = {
				settled: ask ? settle(state, ask) : state.settled,
				editing: without(state.editing, place),
				missed: isMissKept ? state.missed : without(state.missed, place),
			};
			if (!isText || (isSent && !state.drafts.has(place))) {
				const isChanged =
					ask ||
					changed.editing !== state.editing ||
					changed.missed !== state.missed;
				return isChanged ? changed : state;
			}
			const drafts = new Map(state.drafts);
			if (isSent) drafts.delete(place);
			else drafts.set(place, now);
			return { ...changed, drafts };
		}),
	answering: (workspace, terminal) => {
		const before = get();
		const listed = [...before.asks.values()].filter(
			(ask) => ask.workspace === workspace && ask.terminal === terminal,
		);
		return () => {
			for (const ask of listed) {
				const place = placeOf(ask);
				const miss = before.missed.get(place);
				const isMissOver =
					miss && (miss.ask.key === ask.key) !== miss.uncertain;
				set((state) => ({
					settled: settle(state, ask),
					editing:
						state.editing.get(place)?.ask.key === ask.key
							? without(state.editing, place)
							: state.editing,
					missed:
						isMissOver && state.missed.get(place) === miss
							? without(state.missed, place)
							: state.missed,
				}));
			}
		};
	},
	edit: (edit) =>
		set((state) => {
			const place = placeOf(edit.ask);
			const text = state.written.get(wordsKey(edit.ask, edit));
			return {
				editing: new Map(state.editing).set(place, {
					...edit,
					text: text ?? edit.text,
				}),
			};
		}),
	write: (place, text) =>
		set((state) => {
			const edit = state.editing.get(place);
			if (!edit) return state;
			return {
				editing: new Map(state.editing).set(place, { ...edit, text }),
				written: new Map(state.written).set(wordsKey(edit.ask, edit), text),
			};
		}),
	endEdit: (place) =>
		set((state) => ({ editing: without(state.editing, place) })),
	startSend: (place, pick, offered = []) => {
		const state = get();
		if (state.sending.has(place)) return null;
		const edited = state.editing.get(place)?.ask;
		const listed = edited ? state.asks.get(place) : shownAsk(state, place);
		// The listed one has the newest hash. One that's gone is the launcher's to refuse.
		const ask = edited && listed?.key !== edited.key ? edited : listed;
		if (!ask) return null;
		set({
			sending: new Map(state.sending).set(place, { ask, pick, offered }),
			editing: without(state.editing, place),
			missed: without(state.missed, place),
		});
		return ask;
	},
	endSend: (ask, result) =>
		set((state) => {
			const place = placeOf(ask);
			const pick = state.sending.get(place)?.pick;
			if (!pick) return state;
			const sending = without(state.sending, place);
			if (result.isSent) {
				return {
					sending,
					settled: settle(state, ask),
					written: without(state.written, wordsKey(ask, pick)),
				};
			}
			const { why, uncertain } = result;
			return {
				sending,
				settled: uncertain ? settle(state, ask) : state.settled,
				missed: new Map(state.missed).set(place, {
					ask,
					pick,
					why,
					uncertain,
				}),
			};
		}),
	dismiss: (place) =>
		set((state) => ({ missed: without(state.missed, place) })),
}));

let draftsTimer: ReturnType<typeof setTimeout> | undefined;
useFleetAsksStore.subscribe(({ drafts, endDrafts }, before) => {
	if (drafts === before.drafts) return;
	clearTimeout(draftsTimer);
	if (drafts.size === 0) return;
	const oldest = Math.min(...drafts.values());
	draftsTimer = setTimeout(() => endDrafts(), oldest + DRAFT_MS - Date.now());
});
