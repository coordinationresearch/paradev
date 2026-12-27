import type { FleetAsk } from "main/lib/fleet-asks";
import { pressesReturn } from "renderer/lib/terminal/terminal-typed-keys";
import { create } from "zustand";

/** Text typed this recently and not sent may be a draft, so a new question's strip waits. */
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

/** The last question answered or typed over at a place. */
interface Settled {
	id: string;
	/** A repainted screen gives the same question a new id. Null once it left the board. */
	words: string | null;
}

interface FleetAsksState {
	asks: ReadonlyMap<string, FleetAsk>;
	settled: ReadonlyMap<string, Settled>;
	/** Places with a press on its way. */
	sending: ReadonlySet<string>;
	/** When text was last typed at a place and not sent. */
	drafts: ReadonlyMap<string, number>;
	/** Places whose new question waits for a draft to grow old. */
	waiting: ReadonlySet<string>;
	setAsks: (asks: readonly FleetAsk[], now?: number) => void;
	/** Keys or a paste went to the terminal there. */
	typed: (place: string, data: string, now?: number) => void;
	/** Shows the questions whose drafts have grown old. */
	endWaits: (now?: number) => void;
	/**
	 * The app is about to write the user's answer to this terminal. The function it
	 * returns, called once that's sent, hides the question listed now, not a later one.
	 */
	answering: (workspace: string, terminal: string) => () => void;
	/** The question to send, or null while one is on its way there. */
	startSend: (place: string) => FleetAsk | null;
	/** Once done, its strip stays hidden; a refused one can be pressed again. */
	endSend: (ask: FleetAsk, isDone: boolean) => void;
}

function isSettled(ask: FleetAsk, settled: Settled | undefined): boolean {
	return settled?.id === ask.id || settled?.words === wordsOf(ask);
}

function isSame(ask: FleetAsk, other: FleetAsk): boolean {
	return isSettled(ask, { id: other.id, words: wordsOf(other) });
}

/** The question whose strip shows at a place. */
export function shownAsk(
	state: Pick<FleetAsksState, "asks" | "settled" | "waiting">,
	place: string | null,
): FleetAsk | null {
	if (place === null || state.waiting.has(place)) return null;
	return openAsk(state, place);
}

/** The question listed at a place that the user hasn't answered or typed over. */
function openAsk(
	{ asks, settled }: Pick<FleetAsksState, "asks" | "settled">,
	place: string,
): FleetAsk | null {
	const ask = asks.get(place);
	return ask && !isSettled(ask, settled.get(place)) ? ask : null;
}

/** Marks a question answered, unless another one is listed there by now. */
function settle(
	{ asks, settled }: Pick<FleetAsksState, "asks" | "settled">,
	ask: FleetAsk,
): FleetAsksState["settled"] {
	const listed = asks.get(placeOf(ask));
	if (listed && !isSame(listed, ask)) return settled;
	return new Map(settled).set(placeOf(ask), {
		id: ask.id,
		words: listed ? wordsOf(ask) : null,
	});
}

/** The open questions Take can answer, by place, and what was done about each here. */
export const useFleetAsksStore = create<FleetAsksState>((set, get) => ({
	asks: new Map(),
	settled: new Map(),
	sending: new Set(),
	drafts: new Map(),
	waiting: new Set(),
	setAsks: (list, now = Date.now()) => {
		set((state) => {
			const asks = new Map(list.map((ask) => [placeOf(ask), ask]));
			const settled = new Map(state.settled);
			for (const [place, { id }] of settled) {
				if (!asks.has(place)) settled.set(place, { id, words: null });
			}
			const drafts = new Map(
				[...state.drafts].filter(([, at]) => now - at < DRAFT_MS),
			);
			const waiting = new Set(
				[...drafts.keys()].filter((place) => openAsk({ asks, settled }, place)),
			);
			return { asks, settled, drafts, waiting };
		});
		if (get().waiting.size > 0) {
			setTimeout(() => get().endWaits(), DRAFT_MS + 1_000);
		}
	},
	endWaits: (now = Date.now()) =>
		set((state) => ({
			waiting: new Set(
				[...state.waiting].filter(
					(place) => now - (state.drafts.get(place) ?? 0) < DRAFT_MS,
				),
			),
		})),
	typed: (place, data, now = Date.now()) =>
		set((state) => {
			const isSent = pressesReturn(data);
			const isText = isSent || TEXT.test(data.replace(SEQUENCES, ""));
			// Clearing the draft a question waits for doesn't answer it.
			const ask = isText ? openAsk(state, place) : shownAsk(state, place);
			const settled = ask ? settle(state, ask) : state.settled;
			if (!isText) return ask ? { settled } : state;
			if (isSent && !state.drafts.has(place)) return ask ? { settled } : state;
			const drafts = new Map(state.drafts);
			if (isSent) drafts.delete(place);
			else drafts.set(place, now);
			return { settled, drafts };
		}),
	answering: (workspace, terminal) => {
		const listed = [...get().asks.values()].filter(
			(ask) => ask.workspace === workspace && ask.terminal === terminal,
		);
		return () => {
			for (const ask of listed)
				set((state) => ({ settled: settle(state, ask) }));
		};
	},
	startSend: (place) => {
		const state = get();
		const ask = shownAsk(state, place);
		if (!ask || state.sending.has(place)) return null;
		set({ sending: new Set(state.sending).add(place) });
		return ask;
	},
	endSend: (ask, isDone) =>
		set((state) => {
			const sending = new Set(state.sending);
			sending.delete(placeOf(ask));
			return isDone ? { sending, settled: settle(state, ask) } : { sending };
		}),
}));
