import type { FleetAction } from "main/lib/fleet-actions";
import { create } from "zustand";

/** The live prepared actions, by workspace ID. */
export const useFleetActionsStore = create<{
	actions: ReadonlyMap<string, FleetAction>;
	setActions: (actions: readonly FleetAction[]) => void;
}>((set) => ({
	actions: new Map(),
	setActions: (actions) =>
		set({
			actions: new Map(actions.map((action) => [action.workspaceId, action])),
		}),
}));
