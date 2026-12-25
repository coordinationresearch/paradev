import { create } from "zustand";
import type { ShownRow } from "../afterClose";

/**
 * The project workspaces in the order the sidebar shows them, while it shows
 * the fork's order (Manual); null otherwise. The sidebar writes it, and the
 * flows that pick where to go after a workspace closes read it at call time.
 */
interface ShownOrderState {
	rows: readonly ShownRow[] | null;
	setRows: (rows: readonly ShownRow[] | null) => void;
}

export const useShownOrderStore = create<ShownOrderState>()((set) => ({
	rows: null,
	setRows: (rows) => set({ rows }),
}));
