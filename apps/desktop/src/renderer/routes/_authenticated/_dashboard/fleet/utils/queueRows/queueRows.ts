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
 * A session whose Mac is gone goes last: the user can't answer it.
 * `stages` are the folders the rows are filed in, which outrank a name's icon.
 */
export function queueRows(
	rows: readonly DashboardSidebarPinnedWorkspace[],
	stages: ReadonlyMap<string, FolderStage>,
	ranks: QueueRanks,
	now: number,
	gone: ReadonlySet<string> = new Set(),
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
	const isGone = (item: { id: string; hostId: string }) =>
		gone.has(item.hostId) && byId.get(item.id)?.hostIsOnline === false;
	const ordered = [
		...items.filter((item) => !isGone(item)),
		...items.filter(isGone),
	];
	return {
		rows: ordered.flatMap((item) => byId.get(item.id) ?? []),
		stageOf: new Map(items.map((item) => [item.id, item.stage])),
		asking: new Set(
			items.filter((item) => asksUser(item.stage)).map((item) => item.id),
		),
	};
}
