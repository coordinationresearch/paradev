import { create } from "zustand";
import { assignSlots, EMPTY_SLOTS, type Slots } from "../assignSlots";
import {
	insertOrder,
	leaveOrder,
	type Order,
	reorder,
	swapOrder,
} from "../gridOrder";
import { pinnedSlots, useGridPinsStore } from "../gridPins";
import { asksUser, type QueueItem, type Stage } from "../queue";
import { type Holds, trackHolds } from "../trackHolds";

/** The next session comes in this long after the user answers in the chat, or not at all. */
const ADVANCE_MS = 20_000;
/** An answered session still listed as waiting after this is one that waits again. */
const ANSWERED_MS = 60_000;
/** A second press this soon was meant for the session that just left. */
export const SETTLE_MS = 500;
const MAX_LEFT = 20;

/** Why a session is off the grid while it still waits on the user. */
export interface GridAway {
	stage: Stage;
	at: number;
	/** Infinity for one the user skipped. */
	until: number;
}

/** A session that left the grid, for ⌘Z. */
export interface Left {
	workspaceId: string;
	title: string;
	/** `sent` went through the answer buttons, `typed` through the chat. */
	how: "sent" | "typed" | "skipped" | "failed";
	slot: number;
	at: number;
	/** Why the user's answer didn't get there. */
	reason?: string;
}

/** A skip ends with its question, even one that changed while the grid was closed. */
function isStillAway(
	{ stage, at, until }: GridAway,
	item: QueueItem | undefined,
	now: number,
): boolean {
	if (now >= until || item?.stage !== stage) return false;
	return Number.isFinite(until) || item.since === null || item.since <= at;
}

interface Sync {
	ranked: readonly QueueItem[];
	items: ReadonlyMap<string, QueueItem>;
	focusedId: string | null;
	/** Words the user hasn't sent stand in the big session's prompt. */
	isTyping: boolean;
	now: number;
}

interface GridSlotsState {
	/** The big session, then the three cards. */
	slots: Slots;
	/** The session the user brought up himself. It stays until the user answers or skips it. */
	pick: string | null;
	/**
	 * New sessions on their way here. The app lists one before its Mac has made
	 * it, so the grid draws it only once it's created and listed.
	 */
	starting: Readonly<Record<string, "creating" | "created">>;
	away: ReadonlyMap<string, GridAway>;
	/** The newest first. */
	left: readonly Left[];
	movedAt: number;
	sync: (sync: Sync) => void;
	bringUp: (workspaceId: string) => void;
	leave: (item: QueueItem, how: "sent" | "skipped", now?: number) => void;
	/** Brings back the session that left last. `isSent` when its answer is on its way or there. */
	back: (isSent: boolean) => void;
	/** It never got the user's answer, so it waits again. False when the user took it back, so no line says so. */
	failed: (workspaceId: string, reason: string) => boolean;
	release: (workspaceId: string) => void;
	start: (workspaceId: string) => void;
	/** The host can answer with another ID than the one it was sent. */
	created: (workspaceId: string, realId: string) => void;
	arrived: (workspaceId: string) => void;
}

const pinned = () => pinnedSlots(useGridPinsStore.getState().pins);

const waits = (item: QueueItem | undefined) =>
	!!item?.reachable && asksUser(item.stage);

/** The session that takes the big spot when the user answers or skips the one there. */
export function nextUp(
	slots: Slots,
	pins: Slots,
	items: ReadonlyMap<string, QueueItem>,
): string | null {
	const asks = slots.map((id) => id !== null && waits(items.get(id)));
	const [next = null] = reorder(slots, leaveOrder(0, pins, asks));
	return next === slots[0] ? null : next;
}

const without = <T>(record: Readonly<Record<string, T>>, id: string) => {
	const { [id]: _, ...rest } = record;
	return rest;
};

/** In memory, and outlives the screen: leaving the grid and coming back changes nothing. */
export const useGridSlotsStore = create<GridSlotsState>()((set, get) => {
	let holds: Holds = new Map();
	let known: ReadonlyMap<string, QueueItem> = new Map();
	/** A session the user went back to after its answer went, before its stage says so. */
	let answered: string | null = null;

	const asksBySlot = () =>
		get().slots.map((id) => id !== null && waits(known.get(id)));
	const isNextWaiting = (asks: readonly boolean[]) =>
		asks.some(
			(isAsking, slot) =>
				slot > 0 && isAsking && (pinned()[slot] ?? null) === null,
		);
	const setAnsweredAt = (workspaceId: string, answeredAt: number | null) => {
		const hold = holds.get(workspaceId);
		if (hold) holds = new Map(holds).set(workspaceId, { ...hold, answeredAt });
	};

	/** The pins move with their sessions. */
	const move = (order: Order) => {
		set(({ slots }) => ({
			slots: reorder(slots, order),
			movedAt: Date.now(),
		}));
		useGridPinsStore.getState().move(order);
	};
	const stillWaits = (workspaceId: string) =>
		set(({ away }) => {
			const others = new Map(away);
			others.delete(workspaceId);
			return { away: others };
		});
	const place = (slot: number, workspaceId: string) =>
		set(({ slots }) => ({
			slots: slots.map((id, index) => (index === slot ? workspaceId : id)),
		}));
	const noteLeft = (left: Omit<Left, "at">) =>
		set((state) => ({
			left: [{ ...left, at: Date.now() }, ...state.left].slice(0, MAX_LEFT),
		}));
	const unpick = (workspaceId: string) =>
		set(({ pick }) => (pick === workspaceId ? { pick: null } : {}));

	return {
		slots: EMPTY_SLOTS,
		pick: null,
		starting: {},
		away: new Map(),
		left: [],
		movedAt: 0,

		sync: ({ ranked, items, focusedId, isTyping, now }) => {
			known = items;
			const away = new Map(
				[...get().away].filter(([id, one]) =>
					isStillAway(one, items.get(id), now),
				),
			);
			if (away.size !== get().away.size) set({ away });

			const track = () => {
				const tracked = trackHolds({
					holds,
					shown: get().slots.filter((id) => id !== null),
					items,
					focusedId,
					now,
				});
				holds = tracked.holds;
				return tracked;
			};
			const tracked = track();

			const asks = asksBySlot();
			const hasNext = isNextWaiting(asks);
			const [main = null] = get().slots;
			if (main !== null) {
				const item = items.get(main);
				const answeredAt = holds.get(main)?.answeredAt ?? null;
				let isAnswered = answeredAt !== null && now - answeredAt < ADVANCE_MS;
				if (answered === main && !waits(item)) {
					answered = null;
					setAnsweredAt(main, null);
					isAnswered = false;
				}
				if (isAnswered && isTyping) setAnsweredAt(main, now);
				const isKept = pinned().includes(main) || get().pick === main;
				if (item && isAnswered && hasNext && !isTyping) {
					noteLeft({
						workspaceId: main,
						title: item.title,
						how: "typed",
						slot: 0,
					});
					setAnsweredAt(main, null);
					move(leaveOrder(0, pinned(), asks));
					unpick(main);
				} else if (
					!isKept &&
					!tracked.held.has(main) &&
					(item ? !item.reachable && hasNext : true)
				) {
					move(leaveOrder(0, pinned(), asks));
				}
			}
			if (
				get().slots[0] === null &&
				get().slots.some((id) => id !== null && !pinned().includes(id))
			) {
				move(leaveOrder(0, pinned(), asks));
			}

			const { slots, pick } = get();
			const held = new Set(tracked.held);
			if (slots[0]) held.add(slots[0]);
			const pins = pinned();
			const next = assignSlots({
				slots,
				ranked,
				held,
				away: new Set(away.keys()),
				pinned:
					pick !== null && !pins[0] && !pins.includes(pick)
						? [pick, ...pins.slice(1)]
						: pins,
			});
			if (next === slots) return;
			set({ slots: next });
			track();
		},

		bringUp: (workspaceId) => {
			const slot = get().slots.indexOf(workspaceId);
			if (slot > 0) move(swapOrder(0, slot));
			else if (slot === -1) {
				move(insertOrder(0, pinned()));
				place(0, workspaceId);
			}
			// Only an answer from here on moves it.
			setAnsweredAt(workspaceId, null);
			stillWaits(workspaceId);
			set(({ starting }) => ({
				pick: workspaceId,
				// A new session whose place the user has since given away is like any other.
				starting: workspaceId in starting ? starting : {},
			}));
		},

		leave: (item, how, now = Date.now()) => {
			const { slots } = get();
			const slot = slots.indexOf(item.id);
			if (slot === -1) return;
			const isPinnedCard = slot > 0 && pinned().includes(item.id);
			if (isPinnedCard && how === "skipped") return;
			noteLeft({ workspaceId: item.id, title: item.title, how, slot });
			if (isPinnedCard) return;
			const asks = asksBySlot();
			// Nothing else waits, so the user sees the agent start on the user's answer.
			if (slot === 0 && how === "sent" && !isNextWaiting(asks)) return;
			setAnsweredAt(item.id, null);
			unpick(item.id);
			move(leaveOrder(slot, pinned(), asks));
			set(({ away }) => ({
				away: new Map(away).set(item.id, {
					stage: item.stage,
					at: now,
					until: how === "sent" ? now + ANSWERED_MS : Number.POSITIVE_INFINITY,
				}),
			}));
		},

		back: (isSent) => {
			const [last, ...left] = get().left;
			if (!last) return;
			set({ left });
			const { workspaceId } = last;
			if (isSent) answered = workspaceId;
			if (last.slot > 0) {
				if (get().slots.includes(workspaceId)) return;
				const pins = pinned();
				const slot = pins.findIndex(
					(pin, index) => index >= last.slot && pin === null,
				);
				if (slot !== -1) {
					move(insertOrder(slot, pins));
					place(slot, workspaceId);
					stillWaits(workspaceId);
					return;
				}
			}
			get().bringUp(workspaceId);
		},

		failed: (workspaceId, reason) => {
			stillWaits(workspaceId);
			const { left } = get();
			const failed = left.find(
				(one) => one.workspaceId === workspaceId && one.how === "sent",
			);
			if (!failed) return false;
			set({
				left: [
					{ ...failed, how: "failed", reason, at: Date.now() },
					...left.filter((one) => one !== failed),
				],
			});
			return true;
		},

		release: (workspaceId) => {
			unpick(workspaceId);
			set(({ starting }) => ({ starting: without(starting, workspaceId) }));
		},
		start: (workspaceId) => {
			get().bringUp(workspaceId);
			set({ starting: { [workspaceId]: "creating" } });
		},
		created: (workspaceId, realId) =>
			set(({ slots, pick, starting }) => {
				if (!(workspaceId in starting)) return {};
				return {
					slots: slots.map((id) => (id === workspaceId ? realId : id)),
					pick: pick === workspaceId ? realId : pick,
					starting: { [realId]: "created" },
				};
			}),
		arrived: (workspaceId) =>
			set(({ starting }) => ({ starting: without(starting, workspaceId) })),
	};
});

/** Shows a session in the big spot while it starts. One that fails gives it back. */
export async function startInGrid(
	workspaceId: string,
	completed: Promise<{ ok: true; workspaceId: string } | { ok: false }>,
): Promise<void> {
	const { start, created, release, bringUp } = useGridSlotsStore.getState();
	const before = useGridSlotsStore.getState().slots[0] ?? null;
	start(workspaceId);
	const outcome = await completed;
	if (outcome.ok) {
		created(workspaceId, outcome.workspaceId);
		return;
	}
	const isStillThere = useGridSlotsStore.getState().slots[0] === workspaceId;
	release(workspaceId);
	if (isStillThere && before) bringUp(before);
}
