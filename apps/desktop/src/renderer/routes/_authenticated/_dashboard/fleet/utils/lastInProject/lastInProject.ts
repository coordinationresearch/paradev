import { create } from "zustand";
import { persist } from "zustand/middleware";

interface LastInProjectState {
	/** Project id to the workspace last open in it. */
	byProject: Record<string, string>;
	remember: (projectId: string, workspaceId: string) => void;
}

/**
 * The workspace last open in each project, for ⌘⇧↑ and ⌘⇧↓ to return to
 *. Kept across
 * restarts, since an update restarts the app.
 */
export const useLastInProjectStore = create<LastInProjectState>()(
	persist(
		(set) => ({
			byProject: {},
			remember: (projectId, workspaceId) =>
				set((state) =>
					state.byProject[projectId] === workspaceId
						? state
						: {
								byProject: { ...state.byProject, [projectId]: workspaceId },
							},
				),
		}),
		{ name: "fleet-last-in-project-v1", version: 1 },
	),
);
