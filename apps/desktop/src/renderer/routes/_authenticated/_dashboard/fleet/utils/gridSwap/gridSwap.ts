import { create } from "zustand";
import type { Slots } from "../assignSlots";
import { useGridPicksStore } from "../gridPicks";
import { useGridPinsStore } from "../gridPins";
import { openFleetNewWorkspace } from "../newWorkspaceOverlay";
import { focusTile } from "../tileFocus";

interface GridSwapState {
	/** The tile that takes what the user picks in the palette, or null off the grid. */
	slot: number | null;
	/** The session in that tile, which gets the cursor back when the user picks nothing. */
	from: string | null;
	/** The sessions on screen, which the palette leaves out. */
	shown: ReadonlySet<string>;
	/** Whether a tile can draw a session. */
	canShow: (workspaceId: string) => boolean;
	/** The last press in the palette was ⌘Return or a ⌘-click. */
	opensFull: boolean;
	/** The session that gets the cursor when the palette has closed. */
	placed: string | null;
	notePress: (opensFull: boolean) => void;
}

export const useGridSwapStore = create<GridSwapState>()((set) => ({
	slot: null,
	from: null,
	shown: new Set(),
	canShow: () => false,
	opensFull: false,
	placed: null,
	notePress: (opensFull) => set({ opensFull }),
}));

/** The tile the user was in, else an empty one, else the last one the user hasn't pinned. */
export function swapSlot(
	slots: Slots,
	lastId: string | null,
	pinned: Slots,
): number {
	const last = lastId === null ? -1 : slots.indexOf(lastId);
	if (last !== -1) return last;
	const empty = slots.indexOf(null);
	if (empty !== -1) return empty;
	const free = slots.findLastIndex(
		(_, slot) => (pinned[slot] ?? null) === null,
	);
	return free === -1 ? slots.length - 1 : free;
}

export const swapPlaceholder = (slot: number) =>
	`Put a session in tile ${slot + 1}…`;

/**
 * Puts a session in the tile, or goes to the tile that already has it.
 * False when it should open full size.
 */
export function placeInGrid(workspaceId: string): boolean {
	const { slot, shown, canShow, opensFull } = useGridSwapStore.getState();
	if (slot === null || opensFull || !canShow(workspaceId)) return false;
	if (!shown.has(workspaceId)) {
		useGridPinsStore.getState().unpin(slot);
		useGridPicksStore.getState().pick(slot, workspaceId);
	}
	useGridSwapStore.setState({ placed: workspaceId });
	return true;
}

/** Opens New Workspace for the tile. False off the grid. */
export function newInTile(): boolean {
	const { slot } = useGridSwapStore.getState();
	return slot !== null && openFleetNewWorkspace({}, slot);
}

/** The user closed the palette without a pick. */
export function backToTile() {
	const { slot, from } = useGridSwapStore.getState();
	if (slot !== null) useGridSwapStore.setState({ placed: from });
}

/** After the palette, which gives the cursor to nothing by itself. */
export function focusPlaced(): boolean {
	const { placed } = useGridSwapStore.getState();
	if (placed === null) return false;
	useGridSwapStore.setState({ placed: null });
	focusTile(placed);
	return true;
}
