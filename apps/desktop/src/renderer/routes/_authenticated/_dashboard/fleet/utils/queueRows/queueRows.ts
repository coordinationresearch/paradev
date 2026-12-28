import type { WorkspaceRank } from "main/lib/fleet-upkeep";
import type { DashboardSidebarPinnedWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { create } from "zustand";
import { FOLDER_ICON, type FolderStage } from "../orderSidebar";
import {
	asksUser,
	type QueueRanks,
	rankKey,
	rankWorkspaces,
	type Stage,
} from "../queue";

/** The sorter's rank of each open question, for every list in the Queue's order. */
export const useQueueRanks = create<{
	ranks: QueueRanks;
	setRanks: (ranks: readonly WorkspaceRank[]) => void;
}>((set) => ({
	ranks: new Map(),
	setRanks: (ranks) =>
		set({ ranks: new Map(ranks.map((rank) => [rankKey(rank), rank])) }),
}));

/**
 * The rows Queue shows, in the launcher's order, each one's stage by its ID, and
 * which of them wait on the user. A session marked 🚨 or ⭐ is left out, as in Recent: Priority has it.
 * `stages` are the folders the rows are filed in, which outrank a name's icon.
 */
export function queueRows(
	rows: readonly DashboardSidebarPinnedWorkspace[],
	stages: ReadonlyMap<string, FolderStage>,
	ranks: QueueRanks,
	now: number,
): {
	rows: DashboardSidebarPinnedWorkspace[];
	stageOf: ReadonlyMap<string, Stage>;
	asking: ReadonlySet<string>;
} {
	const byId = new Map(rows.map((row) => [row.id, row]));
	const items = rankWorkspaces(
		rows.map((row) => {
			const stage = stages.get(row.id);
			return {
				id: row.id,
				hostId: row.hostId,
				name: row.name,
				tags: stage && [FOLDER_ICON[stage]],
				updatedAt: row.updatedAt,
				lastActivityAt: row.lastActivityAt,
				hostReachable: row.hostIsOnline !== false,
			};
		}),
		now,
		ranks,
	).filter((item) => item.priority === null);
	return {
		rows: items.flatMap((item) => byId.get(item.id) ?? []),
		stageOf: new Map(items.map((item) => [item.id, item.stage])),
		asking: new Set(
			items.filter((item) => asksUser(item.stage)).map((item) => item.id),
		),
	};
}
