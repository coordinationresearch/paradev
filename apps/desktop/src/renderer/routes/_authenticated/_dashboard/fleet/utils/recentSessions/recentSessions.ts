import type { DashboardSidebarPinnedWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { readName } from "../queue";

/** How many sessions Recent lists. */
export const RECENT_ROWS = 5;
/** Enough that the closed and marked ones among them leave a full list. */
const KEPT = 40;

interface RecentSessionsState {
	/** Workspace ids the user worked in, newest first. */
	ids: string[];
	remember: (workspaceId: string) => void;
}

/** The sessions the user last worked in. Kept across restarts, since an update restarts the app. */
export const useRecentSessionsStore = create<RecentSessionsState>()(
	persist(
		(set) => ({
			ids: [],
			remember: (workspaceId) =>
				set((state) =>
					state.ids[0] === workspaceId
						? state
						: {
								ids: [
									workspaceId,
									...state.ids.filter((id) => id !== workspaceId),
								].slice(0, KEPT),
							},
				),
		}),
		{ name: "fleet-recent-sessions-v1", version: 1 },
	),
);

/**
 * The rows Recent shows. A session marked 🚨 or ⭐ is left out: Priority, right
 * above, has it. One that's closed or in a hidden project has no row to show.
 */
export function recentRows(
	ids: readonly string[],
	rows: readonly DashboardSidebarPinnedWorkspace[],
): DashboardSidebarPinnedWorkspace[] {
	const byId = new Map(rows.map((row) => [row.id, row]));
	return ids
		.flatMap((id) => byId.get(id) ?? [])
		.filter((row) => readName(row.name).priority === null)
		.slice(0, RECENT_ROWS);
}
