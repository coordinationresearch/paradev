import type { FleetAsk } from "main/lib/fleet-asks";
import {
	isRelease,
	pressesReturn,
} from "renderer/lib/terminal/terminal-typed-keys";
import { create } from "zustand";
import { draftAfter } from "../chatDrafts";
import type { SentMessage } from "../terminalChat";

/** Text typed this recently and not sent may be a draft: a new question waits, and the keys are the user's. */
const DRAFT_MS = 2 * 60_000;

/** The agent's file has an answer long before this. */
const LANDED_MS = 30_000;

const ESC = "\x1b";
const SEQUENCES = new RegExp(
	`${ESC}\\[[\\d;:?<>]*[A-Za-z~]|${ESC}O[A-Za-z]|${ESC}[^\\r]`,
	"g",
);
const ATTACH_IMAGE = "\x16";
const TEXT = new RegExp(
	`[${ATTACH_IMAGE}\\x20-\\x7e\\u0080-\\uffff]|${ESC}\\r`,
);

// ⌫, ⌦, ⌃U, ⌃W, ⌃K and their ⌥ kin, plain or in the kitty protocol.
const ERASES = new RegExp(
	`^(?:${ESC}?[\\x7f\\b]|[\\x0b\\x15\\x17]|${ESC}d|${ESC}\\[3(?:;\\d+)?~|${ESC}\\[(?:8|127)(?:;[\\d:]+)?u|${ESC}\\[(?:107|117|119);5(?::[12])?u)+$`,
);

const PLAIN = /^[\x20-\x7e\u0080-\uffff]+$/;
/** The erasing `draftAfter` follows exactly. */
const COUNTED = new RegExp(`^(?:\\x7f+|[\\x03\\x15]|${ESC}\\[(?:99|117);5u)$`);
/** How long a paste, or an image Claude reads from the clipboard, may take to reach the box. */
const ARRIVES_MS = 10_000;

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
	/** `typed` is what this window typed, and when the turn it answers ended by the session's Mac. */
	| { isSent: true; typed?: Pick<SentMessage, "text" | "after"> }
	| { isSent: false; why: string | null; uncertain: boolean };

/** A suggested answer the user has open for editing. */
export interface FleetEdit {
	ask: FleetQuestion;
	set: string;
	n: number;
	text: string;
}

/** What the agent at a place last did, by its own Mac. */
export interface AgentTurn {
	isWorking: boolean;
	/** In milliseconds. */
	at: number;
}

/** How far the clocks of two Macs may be apart (chap/questions.py's SKEW_S). */
export const SKEW_MS = 5_000;

/** What the user has begun in the agent's box and not sent. */
interface Begun {
	/** The question the user's text hides, which comes back when the box is empty again. */
	key: string | null;
	/** Text the user typed that the box hasn't shown and the user hasn't erased. */
	unseen: string;
	/** The last key wasn't text. */
	isErasing: boolean;
	/** Before this, more may be on its way to an empty box. */
	until: number;
}

interface FleetAsksState {
	asks: ReadonlyMap<string, FleetQuestion>;
	known: ReadonlyMap<string, Known>;
	/** The keys of the questions answered, maybe answered, or typed over. One typed over leaves when the user erases that. */
	settled: ReadonlySet<string>;
	/** The answer on its way at a place. No question shows there until that ends. */
	sending: ReadonlyMap<string, FleetSend>;
	/** The answer this window last typed in a terminal, by terminal, for the chat view to show until the agent's file has it. */
	landed: ReadonlyMap<string, SentMessage>;
	/** The last answer at a place that didn't surely go. */
	missed: ReadonlyMap<string, FleetMiss>;
	/** It stays open when its question leaves the board, so no words of the user's go with it. */
	editing: ReadonlyMap<string, FleetEdit>;
	/** The user's words for each suggested answer the user has opened, by `wordsKey`. */
	written: ReadonlyMap<string, string>;
	/** When text was last typed at a place and not sent. */
	drafts: ReadonlyMap<string, number>;
	begun: ReadonlyMap<string, Begun>;
	turns: ReadonlyMap<string, AgentTurn>;
	/** How many uploads are on their way to a place. No question shows there until they end. */
	uploads: ReadonlyMap<string, number>;
	setAsks: (asks: readonly FleetAsk[], now?: number) => void;
	/** The agent there began or ended a turn. Null when no agent runs there. */
	turned: (place: string, turn: AgentTurn | null) => void;
	/** Keys or a paste went to the terminal there. */
	typed: (place: string, data: string, now?: number) => void;
	/** The agent's box shows this text now, or "" when it waits, empty. */
	drew: (place: string, draft: string, now?: number) => void;
	/** Files are on their way to the terminal there, until the function it returns is called. */
	attaching: (place: string) => () => void;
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
	/** Leaves a newer answer there. */
	forgetLanded: (terminal: string, answer: SentMessage) => void;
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
		"asks" | "settled" | "sending" | "missed" | "drafts" | "uploads" | "turns"
	>,
	place: string | null,
): FleetQuestion | null {
	if (place === null || state.sending.has(place)) return null;
	if (state.uploads.get(place)) return null;
	const ask = openAsk(state, place);
	if (ask && isPast(ask, state.turns.get(place))) return null;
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

/** The agent has worked since Fleet read this question, so its screen asks something else by now. */
function isPast({ seenAt }: FleetAsk, turn: AgentTurn | undefined): boolean {
	if (!turn) return false;
	if (turn.isWorking) return true;
	return seenAt !== undefined && turn.at > seenAt * 1000 + SKEW_MS;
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

/** The user's text without its spaces, since the box wraps it. */
const inkOf = (text: string) => text.replace(/\s+/g, "");

/** What the user has begun after a key that isn't text. */
function erased(begun: Begun, data: string, now: number): Begun {
	const unseen = draftAfter(begun.unseen, data);
	// Which of the unseen text it took is a guess, so that gets time to be drawn.
	const isGuess = begun.unseen !== "" && !COUNTED.test(data);
	const until = isGuess ? now + ARRIVES_MS : begun.until;
	const isSame =
		begun.isErasing && unseen === begun.unseen && until === begun.until;
	return isSame ? begun : { ...begun, unseen, isErasing: true, until };
}

/** What the user has begun stays, but erasing it no longer brings that question back. */
function withoutKey(
	begun: FleetAsksState["begun"],
	place: string,
	key: string,
): FleetAsksState["begun"] {
	const there = begun.get(place);
	if (there?.key !== key) return begun;
	return new Map(begun).set(place, { ...there, key: null });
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
	landed: new Map(),
	missed: new Map(),
	editing: new Map(),
	written: new Map(),
	drafts: new Map(),
	begun: new Map(),
	turns: new Map(),
	uploads: new Map(),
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
	turned: (place, turn) =>
		set((state) => ({
			turns: turn
				? new Map(state.turns).set(place, turn)
				: without(state.turns, place),
		})),
	endDrafts: (now = Date.now()) =>
		set((state) => ({ drafts: freshDrafts(state.drafts, now) })),
	typed: (place, data, now = Date.now()) =>
		set((state) => {
			if (isRelease(data)) return state;
			const before = state.begun.get(place);
			// Erasing answers nothing, and the user may hold ⌫ after the box is empty.
			if (ERASES.test(data)) {
				const editing = without(state.editing, place);
				const next = before && erased(before, data, now);
				if (!next || next === before) {
					return editing === state.editing ? state : { editing };
				}
				return { editing, begun: new Map(state.begun).set(place, next) };
			}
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
			const begun = new Map(state.begun);
			if (isSent) begun.delete(place);
			else if (isText) {
				const isPlain = PLAIN.test(data);
				begun.set(place, {
					key: ask?.key ?? before?.key ?? null,
					unseen: isPlain
						? draftAfter(before?.unseen ?? "", data)
						: (before?.unseen ?? ""),
					isErasing: false,
					until: isPlain ? (before?.until ?? 0) : now + ARRIVES_MS,
				});
			} else if (before) begun.set(place, erased(before, data, now));
			const changed = {
				begun,
				settled: ask ? settle(state, ask) : state.settled,
				editing: without(state.editing, place),
				missed: isMissKept ? state.missed : without(state.missed, place),
			};
			if (!isText || (isSent && !state.drafts.has(place))) {
				const isChanged =
					ask ||
					before ||
					changed.editing !== state.editing ||
					changed.missed !== state.missed;
				return isChanged ? changed : state;
			}
			const drafts = new Map(state.drafts);
			if (isSent) drafts.delete(place);
			else drafts.set(place, now);
			return { ...changed, drafts };
		}),
	drew: (place, draft, now = Date.now()) =>
		set((state) => {
			const begun = state.begun.get(place);
			if (!begun) return state;
			if (draft !== "") {
				if (!begun.unseen || !inkOf(draft).includes(inkOf(begun.unseen))) {
					return state;
				}
				const seen = { ...begun, unseen: "" };
				return { begun: new Map(state.begun).set(place, seen) };
			}
			if (!begun.isErasing || begun.unseen || now < begun.until) return state;
			const settled = new Set(state.settled);
			if (begun.key !== null) settled.delete(begun.key);
			return {
				settled,
				begun: without(state.begun, place),
				drafts: without(state.drafts, place),
			};
		}),
	attaching: (place) => {
		const add = (count: number) =>
			set((state) => ({
				editing: count > 0 ? without(state.editing, place) : state.editing,
				uploads: new Map(state.uploads).set(
					place,
					(state.uploads.get(place) ?? 0) + count,
				),
			}));
		add(1);
		return () => add(-1);
	},
	answering: (workspace, terminal) => {
		const before = get();
		const listed = [...before.asks.values()].filter(
			(ask) => ask.workspace === workspace && ask.terminal === terminal,
		);
		return () => {
			for (const ask of listed) {
				const place = placeOf(ask);
				set((state) => ({
					settled: settle(state, ask),
					begun: withoutKey(state.begun, place, ask.key),
					editing:
						state.editing.get(place)?.ask.key === ask.key
							? without(state.editing, place)
							: state.editing,
				}));
			}
			for (const [place, miss] of before.missed) {
				if (miss.ask.workspace !== workspace) continue;
				if (miss.ask.terminal !== terminal) continue;
				if (miss.uncertain && !isAnother(before, miss)) continue;
				set((state) =>
					state.missed.get(place) === miss
						? { missed: without(state.missed, place) }
						: state,
				);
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
			landed: without(state.landed, ask.terminal),
			editing: without(state.editing, place),
			missed: without(state.missed, place),
		});
		return ask;
	},
	endSend: (ask, result) => {
		const sentAt = Date.now();
		const answer = result.isSent &&
			result.typed && {
				...result.typed,
				id: `answer-${sentAt}`,
				sentAt,
				before: 0,
			};
		set((state) => {
			const place = placeOf(ask);
			const pick = state.sending.get(place)?.pick;
			if (!pick) return state;
			const sending = without(state.sending, place);
			if (result.isSent) {
				return {
					sending,
					landed: answer
						? new Map(state.landed).set(ask.terminal, answer)
						: state.landed,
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
		});
		if (answer) {
			setTimeout(() => get().forgetLanded(ask.terminal, answer), LANDED_MS);
		}
	},
	forgetLanded: (terminal, answer) =>
		set((state) =>
			state.landed.get(terminal) === answer
				? { landed: without(state.landed, terminal) }
				: state,
		),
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
