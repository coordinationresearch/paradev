import { create } from "zustand";

/** A Mac that comes back sooner than this never turned a row gray. */
export const GONE_AFTER_MS = 30_000;
/** Fleet continues a session on another Mac only after this long. */
export const SILENT_AFTER_MS = 10 * 60_000;

/**
 * Longer than Fleet's reading of a Mac's load lasts (`STALE_S` in
 * `main/lib/fleet-loads`, and its poll). A Mac gone this long that still has a
 * reading was read since, so it is up and only its Paradev is gone.
 */
export const PAST_LOADS_MS = 100_000;

export interface MacReading {
	hostId: string;
	isOnline: boolean;
	/** The relay answered, and that Mac isn't connected to it. */
	isAbsent: boolean;
}

/**
 * Since when the relay has said each Mac is absent. A Mac that merely doesn't
 * answer stays gone, but never becomes gone: with this Mac's own internet
 * down, as on a plane, no Mac answers and none of them is at fault.
 */
export function nextAbsent(
	last: ReadonlyMap<string, number>,
	readings: readonly MacReading[],
	gone: ReadonlySet<string>,
	now: number,
): ReadonlyMap<string, number> {
	const next = new Map<string, number>();
	for (const { hostId, isOnline, isAbsent } of readings) {
		if (isOnline) continue;
		if (isAbsent || gone.has(hostId)) next.set(hostId, last.get(hostId) ?? now);
	}
	return next;
}

/**
 * The Macs that are gone, those of them that have been for `PAST_LOADS_MS` and
 * for `SILENT_AFTER_MS`, and how long until that changes. One that never answered since the app
 * opened counts as silent at once: it may have been gone for hours.
 */
export function settleAbsent(
	absent: ReadonlyMap<string, number>,
	answered: ReadonlySet<string>,
	now: number,
): {
	gone: Set<string>;
	pastLoads: Set<string>;
	silent: Set<string>;
	next: number | null;
} {
	const gone = new Set<string>();
	const pastLoads = new Set<string>();
	const silent = new Set<string>();
	const waits: number[] = [];
	for (const [hostId, since] of absent) {
		const silentAfter = answered.has(hostId) ? SILENT_AFTER_MS : GONE_AFTER_MS;
		for (const [macs, after] of [
			[gone, GONE_AFTER_MS],
			[pastLoads, PAST_LOADS_MS],
			[silent, silentAfter],
		] as const) {
			const wait = since + after - now;
			if (wait <= 0) macs.add(hostId);
			else waits.push(wait);
		}
	}
	const next = waits.length ? Math.min(...waits) : null;
	return { gone, pastLoads, silent, next };
}

/** The Macs that are gone, not just slow to answer, by host ID. */
export const useGoneMacsStore = create<{
	gone: ReadonlySet<string>;
	pastLoads: ReadonlySet<string>;
	silent: ReadonlySet<string>;
}>(() => ({ gone: new Set(), pastLoads: new Set(), silent: new Set() }));

/** The sessions whose rows are gray, which ⌘↑ and ⌘↓ pass over. */
export function idsOnGoneMacs(
	workspaces: readonly {
		id: string;
		hostId: string;
		hostIsOnline: boolean | null;
	}[],
	gone: ReadonlySet<string>,
): ReadonlySet<string> {
	return new Set(
		workspaces
			.filter((row) => row.hostIsOnline === false && gone.has(row.hostId))
			.map((row) => row.id),
	);
}

/** The user can't answer a gone Mac's sessions, so they go under the ones the user can. The same array when nothing moves. */
export function goneLast<T extends { id: string }>(
	rows: T[],
	goneIds: ReadonlySet<string>,
): T[] {
	const firstGone = rows.findIndex((row) => goneIds.has(row.id));
	if (
		firstGone < 0 ||
		rows.slice(firstGone).every((row) => goneIds.has(row.id))
	)
		return rows;
	return [
		...rows.filter((row) => !goneIds.has(row.id)),
		...rows.filter((row) => goneIds.has(row.id)),
	];
}

/** Whether one Mac is gone. A row redraws only when its own Mac's answer changes. */
export function useMacGone(hostId: string): boolean {
	return useGoneMacsStore((state) => state.gone.has(hostId));
}

/** Whether one Mac has been gone long enough to continue its sessions elsewhere. */
export function useMacSilent(hostId: string): boolean {
	return useGoneMacsStore((state) => state.silent.has(hostId));
}
