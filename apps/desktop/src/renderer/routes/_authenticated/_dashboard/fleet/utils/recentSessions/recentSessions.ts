import type { WorkspaceWrote } from "main/lib/fleet-upkeep";
import type { DashboardSidebarPinnedWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { goneLast } from "../goneMacs";
import { readName } from "../queue";

/** How many sessions Recent lists before "Show N more". */
export const RECENT_ROWS = 5;
/** How many it lists opened up. */
export const RECENT_ROWS_OPENED = 25;
/** More than the user has open: one Fleet says began earlier, but left out here, would show as new. */
const KEPT = 300;
/** How long a session the user hasn't written to counts from when it was made, as on the phone. */
const NEW_FOR_MS = 3 * 60 * 60 * 1000;

type Times = Readonly<Record<string, number>>;

interface RecentSessionsState {
	/** When the user last wrote to each session or started it, in epoch ms, by workspace id. */
	times: Times;
	/** When each session that moved between Macs, and that the user never wrote to, began. */
	began: Times;
	/** The user wrote to this session just now, or started it. */
	remember: (workspaceId: string) => void;
	/** Fleet's times, which have what the user sent from anywhere, minutes late. The later one stands. */
	merge: (wrote: readonly WorkspaceWrote[]) => void;
}

/** The newest first. */
export function recentIds(times: Times): string[] {
	return Object.keys(times).sort((a, b) => (times[b] ?? 0) - (times[a] ?? 0));
}

/**
 * Those times, and when each new session the user hasn't written to was made, whoever
 * started it. A row's date says a session that only moved between Macs is new,
 * so `began` stands over it. A project's own checkout is no session.
 */
export function recentTimes(
	times: Times,
	began: Times,
	rows: readonly Pick<
		DashboardSidebarPinnedWorkspace,
		"id" | "type" | "createdAt"
	>[],
	now: number,
): Times {
	const all: Record<string, number> = { ...times };
	for (const { id, type, createdAt } of rows) {
		const made = began[id] ?? createdAt.getTime();
		if (all[id] !== undefined || type === "local") continue;
		if (now - made < NEW_FOR_MS) all[id] = Math.min(made, now);
	}
	return all;
}

function withTimes(times: Times, wrote: readonly WorkspaceWrote[]): Times {
	const now = Date.now();
	const next: Record<string, number> = { ...times };
	for (const { id, at } of wrote) {
		// A Mac whose clock is ahead can't hold a session at the top.
		next[id] = Math.max(next[id] ?? 0, Math.min(at, now));
	}
	return Object.fromEntries(
		recentIds(next)
			.slice(0, KEPT)
			.map((id) => [id, next[id] ?? 0]),
	);
}

/** When the user last wrote to each session. Kept across restarts, since an update restarts the app. */
export const useRecentSessionsStore = create<RecentSessionsState>()(
	persist(
		(set) => ({
			times: {},
			began: {},
			remember: (id) =>
				set(({ times }) => ({
					times: withTimes(times, [{ id, at: Date.now() }]),
				})),
			merge: (wrote) =>
				set(({ times }) => ({
					times: withTimes(
						times,
						wrote.filter((row) => !row.began),
					),
					began: Object.fromEntries(
						wrote.filter((row) => row.began).map(({ id, at }) => [id, at]),
					),
				})),
		}),
		{
			name: "fleet-recent-sessions-v1",
			version: 2,
			// `began` comes again with Fleet's next times.
			partialize: ({ times }) => ({ times }),
			// Version 1 kept what the user had open, which says nothing about what the user wrote to.
			migrate: () => ({ times: {} }),
		},
	),
);

/**
 * The rows Recent shows opened up. A session marked 🚨 or ⭐ is left out: Priority, right
 * above, has it. One that's closed or in a hidden project has no row to show.
 * The ones in `goneIds` go last, among the same rows: an older
 * session never takes the place of one on a gone Mac.
 */
export function recentRows(
	ids: readonly string[],
	rows: readonly DashboardSidebarPinnedWorkspace[],
	goneIds: ReadonlySet<string> = new Set(),
): DashboardSidebarPinnedWorkspace[] {
	const byId = new Map(rows.map((row) => [row.id, row]));
	const listed = ids
		.flatMap((id) => byId.get(id) ?? [])
		.filter((row) => readName(row.name).priority === null)
		.slice(0, RECENT_ROWS_OPENED);
	return goneLast(listed, goneIds);
}
