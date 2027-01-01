import { create } from "zustand";
import { persist } from "zustand/middleware";

const MAX_WORKSPACES = 500;

interface HandledRepliesState {
	/** By workspace, when the last reply that changed the user's tabs was written. */
	at: Record<string, number>;
	note: (workspaceId: string, at: number) => void;
}

/** So a site the user closed doesn't come back after a restart. */
export const handledReplies = create<HandledRepliesState>()(
	persist(
		(set) => ({
			at: {},
			note: (workspaceId, at) =>
				set((state) => {
					const { [workspaceId]: _, ...others } = state.at;
					const kept = Object.entries(others).slice(-(MAX_WORKSPACES - 1));
					return { at: { ...Object.fromEntries(kept), [workspaceId]: at } };
				}),
		}),
		{ name: "fleet-handled-replies-v1", version: 1 },
	),
);
