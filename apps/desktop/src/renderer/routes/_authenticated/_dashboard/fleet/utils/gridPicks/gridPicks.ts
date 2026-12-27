import { create } from "zustand";
import { EMPTY_SLOTS, type Slots } from "../assignSlots";
import { useGridPinsStore } from "../gridPins";

export const withPick = (
	picks: Slots,
	slot: number,
	workspaceId: string,
): Slots =>
	picks.map((id, index) => {
		if (index === slot) return workspaceId;
		return id === workspaceId ? null : id;
	});

export const withoutPick = (picks: Slots, workspaceId: string): Slots =>
	picks.includes(workspaceId)
		? picks.map((id) => (id === workspaceId ? null : id))
		: picks;

/** The session each tile keeps, pinned or picked. */
export const heldSlots = (pinned: Slots, picks: Slots): Slots =>
	pinned.map((id, slot) => {
		const pick = picks[slot] ?? null;
		return id ?? (pinned.includes(pick) ? null : pick);
	});

/** Which tiles the queue leaves alone until the user skips them. */
export function picksLine(picks: Slots, skipKeys: string): string | null {
	const tiles = picks.flatMap((id, slot) => (id === null ? [] : [slot + 1]));
	const last = tiles.at(-1);
	if (last === undefined) return null;
	if (tiles.length === 1) return `Tile ${last} stays until ${skipKeys}`;
	return `Tiles ${tiles.slice(0, -1).join(", ")} and ${last} stay until ${skipKeys}`;
}

interface GridPicksState {
	/** The session the user chose for each tile. The queue never takes it back. */
	picks: Slots;
	/**
	 * New sessions on their way to a tile. The app lists one before its Mac has
	 * made it, so a tile draws it only once it's created and listed.
	 */
	starting: Readonly<Record<string, "creating" | "created">>;
	pick: (slot: number, workspaceId: string) => void;
	release: (workspaceId: string) => void;
	start: (slot: number, workspaceId: string) => void;
	/** The host can answer with another ID than the one it was sent. */
	created: (workspaceId: string, realId: string) => void;
	arrived: (workspaceId: string) => void;
}

type Tiles = Pick<GridPicksState, "picks" | "starting">;

/** A new session whose tile the user has since given to another is like any other. */
const onlyPicked = ({ picks, starting }: Tiles): Tiles => ({
	picks,
	starting: Object.fromEntries(
		Object.entries(starting).filter(([id]) => picks.includes(id)),
	),
});

/** In memory. A pin is what the user keeps across restarts. */
export const useGridPicksStore = create<GridPicksState>()((set) => ({
	picks: EMPTY_SLOTS,
	starting: {},
	pick: (slot, workspaceId) =>
		set(({ picks, starting }) =>
			onlyPicked({ picks: withPick(picks, slot, workspaceId), starting }),
		),
	release: (workspaceId) =>
		set(({ picks, starting }) =>
			onlyPicked({ picks: withoutPick(picks, workspaceId), starting }),
		),
	start: (slot, workspaceId) =>
		set(({ picks, starting }) =>
			onlyPicked({
				picks: withPick(picks, slot, workspaceId),
				starting: { ...starting, [workspaceId]: "creating" },
			}),
		),
	created: (workspaceId, realId) =>
		set(({ picks, starting }) =>
			onlyPicked({
				picks: picks.map((id) => (id === workspaceId ? realId : id)),
				starting: { ...starting, [realId]: "created" },
			}),
		),
	arrived: (workspaceId) =>
		set(({ starting: { [workspaceId]: _, ...starting } }) => ({ starting })),
}));

/** Shows a session in a tile while it starts. A failed one gives the tile back. */
export async function startInTile(
	slot: number,
	workspaceId: string,
	completed: Promise<{ ok: true; workspaceId: string } | { ok: false }>,
): Promise<void> {
	const { start, created, release, pick } = useGridPicksStore.getState();
	const pins = useGridPinsStore.getState();
	const pinBefore = pins.pins[slot] ?? null;
	const pickBefore = useGridPicksStore.getState().picks[slot] ?? null;
	if (pinBefore) pins.unpin(slot);
	start(slot, workspaceId);

	const outcome = await completed;
	if (outcome.ok) {
		created(workspaceId, outcome.workspaceId);
		return;
	}
	const isStillThere = useGridPicksStore.getState().picks[slot] === workspaceId;
	release(workspaceId);
	if (!isStillThere) return;
	if (pinBefore) pins.pin(slot, pinBefore);
	else if (pickBefore) pick(slot, pickBefore);
}
