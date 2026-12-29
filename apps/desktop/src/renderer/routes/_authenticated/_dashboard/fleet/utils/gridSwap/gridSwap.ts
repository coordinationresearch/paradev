import { create } from "zustand";
import { useGridSlotsStore } from "../gridSlots";
import { openFleetNewWorkspace } from "../newWorkspaceOverlay";
import { focusTile } from "../tileFocus";

interface GridSwapState {
	/** Whether what the user picks in the palette comes to the grid. */
	isOn: boolean;
	/** The sessions on the grid, which the palette leaves out. */
	shown: ReadonlySet<string>;
	/** Whether the grid can draw a session. */
	canShow: (workspaceId: string) => boolean;
	/** The last press in the palette was ⌘Return or a ⌘-click. */
	opensFull: boolean;
	/** The session that gets the cursor when the palette has closed. */
	placed: string | null;
	notePress: (opensFull: boolean) => void;
}

export const useGridSwapStore = create<GridSwapState>()((set) => ({
	isOn: false,
	shown: new Set(),
	canShow: () => false,
	opensFull: false,
	placed: null,
	notePress: (opensFull) => set({ opensFull }),
}));

export const SWAP_PLACEHOLDER = "Bring up a session…";

/** Puts a session in the big spot. False when it should open full size. */
export function placeInGrid(workspaceId: string): boolean {
	const { isOn, canShow, opensFull } = useGridSwapStore.getState();
	if (!isOn || opensFull || !canShow(workspaceId)) return false;
	useGridSlotsStore.getState().bringUp(workspaceId);
	useGridSwapStore.setState({ placed: workspaceId });
	return true;
}

/** Opens New Workspace for the big spot. False off the grid. */
export const newInGrid = (): boolean =>
	useGridSwapStore.getState().isOn && openFleetNewWorkspace({}, true);

/** The user closed the palette without a pick. */
export function backToGrid() {
	if (!useGridSwapStore.getState().isOn) return;
	const [main = null] = useGridSlotsStore.getState().slots;
	useGridSwapStore.setState({ placed: main });
}

/** After the palette, which gives the cursor to nothing by itself. */
export function focusPlaced(): boolean {
	const { placed } = useGridSwapStore.getState();
	if (placed === null) return false;
	useGridSwapStore.setState({ placed: null });
	focusTile(placed);
	return true;
}
