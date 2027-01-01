import { create } from "zustand";

interface MovingSessionsState {
	/** Where each session on its way goes, by the workspace it leaves. */
	toByWorkspaceId: Record<string, string>;
	start: (workspaceId: string, to: string) => void;
	end: (workspaceId: string) => void;
}

export const useMovingSessionsStore = create<MovingSessionsState>()((set) => ({
	toByWorkspaceId: {},
	start: (workspaceId, to) =>
		set((state) => ({
			toByWorkspaceId: { ...state.toByWorkspaceId, [workspaceId]: to },
		})),
	end: (workspaceId) =>
		set((state) => {
			const { [workspaceId]: _ended, ...toByWorkspaceId } =
				state.toByWorkspaceId;
			return { toByWorkspaceId };
		}),
}));

/** Where this workspace's session is going, while it is on its way. */
export const useMovingTo = (workspaceId: string): string | undefined =>
	useMovingSessionsStore((state) => state.toByWorkspaceId[workspaceId]);
