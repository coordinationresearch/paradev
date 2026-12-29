import { create } from "zustand";
import type { Stage } from "../queue";
import { CHAT_VIEW } from "../tileViews";

interface TileChoicesState {
	/** The view the user turned each session's tile to, and the stage it was in then. */
	choices: Readonly<Record<string, { key: string; stage: Stage }>>;
	/** The page or website each tile showed last, for the flip. */
	lastBeside: Readonly<Record<string, string>>;
	choose: (workspaceId: string, key: string, stage: Stage) => void;
	forget: (workspaceId: string) => void;
}

/** In memory: outlives the screen, so leaving the grid and coming back changes nothing. */
export const useTileChoicesStore = create<TileChoicesState>()((set) => ({
	choices: {},
	lastBeside: {},
	choose: (workspaceId, key, stage) =>
		set((state) => {
			const before = state.choices[workspaceId];
			if (before?.key === key && before.stage === stage) return state;
			return {
				choices: { ...state.choices, [workspaceId]: { key, stage } },
				lastBeside:
					key === CHAT_VIEW.key
						? state.lastBeside
						: { ...state.lastBeside, [workspaceId]: key },
			};
		}),
	forget: (workspaceId) =>
		set((state) => {
			const { [workspaceId]: _, ...choices } = state.choices;
			return { choices };
		}),
}));
