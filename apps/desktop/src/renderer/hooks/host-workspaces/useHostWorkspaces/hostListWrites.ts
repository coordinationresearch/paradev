import {
	hashKey,
	type QueryClient,
	type QueryKey,
} from "@tanstack/react-query";
import type { HostWorkspaceRow } from "./useHostWorkspaces.utils";

/**
 * Fleet: keeps a host's list from undoing a newer change. A list fetch takes
 * a second or two through the relay, and every live update and local write
 * patches the cache meanwhile. Its answer used to replace the whole list, so a
 * workspace closed while one was in flight came back in the sidebar
 * (2026-12-19: 2 of 4 closes in two minutes).
 *
 * A row written after the fetch began keeps its cached version. The next
 * fetch is newer than the write, so the host still has the last word.
 */
type HeldPatch = Partial<HostWorkspaceRow>;
interface HostListWrites {
	clock: number;
	/** When each workspace's row was last written, by `clock`. */
	writtenAt: Map<string, number>;
	/** Changes sent to the host and not yet answered. */
	held: Map<string, Set<HeldPatch>>;
}

const writesByClient = new WeakMap<QueryClient, Map<string, HostListWrites>>();

function writesFor(client: QueryClient, key: QueryKey): HostListWrites {
	let byHost = writesByClient.get(client);
	if (!byHost) {
		byHost = new Map();
		writesByClient.set(client, byHost);
	}
	const hash = hashKey(key);
	let writes = byHost.get(hash);
	if (!writes) {
		writes = { clock: 0, writtenAt: new Map(), held: new Map() };
		byHost.set(hash, writes);
	}
	return writes;
}

/** Call with every cache write that isn't a list fetch's answer. */
export function noteHostListWrite(
	client: QueryClient,
	key: QueryKey,
	workspaceId: string,
): void {
	const writes = writesFor(client, key);
	writes.clock += 1;
	writes.writtenAt.set(workspaceId, writes.clock);
}

/**
 * Keeps `patch` on a row until the host has answered the change that set it:
 * a fetch or live update that starts before the host commits still carries the
 * old value. Release once the request settles, before any rollback.
 */
export function holdHostListPatch(
	client: QueryClient,
	key: QueryKey,
	workspaceId: string,
	patch: HeldPatch,
): () => void {
	const { held } = writesFor(client, key);
	const patches = held.get(workspaceId) ?? new Set();
	// The newest change to a field wins, whichever the host answers first.
	for (const older of patches) {
		for (const field of Object.keys(patch)) {
			delete older[field as keyof HeldPatch];
		}
	}
	const own = { ...patch };
	patches.add(own);
	held.set(workspaceId, patches);
	return () => {
		if (!patches.delete(own)) return;
		if (patches.size === 0 && held.get(workspaceId) === patches) {
			held.delete(workspaceId);
		}
		// Fetches that began during the hold may have read the old row.
		noteHostListWrite(client, key, workspaceId);
	};
}

/** A live update's rows, with any unanswered change put back on its row. */
export function keepHeldPatches(
	client: QueryClient,
	key: QueryKey,
	workspaceId: string,
	rows: HostWorkspaceRow[] | undefined,
): HostWorkspaceRow[] | undefined {
	const patches = writesFor(client, key).held.get(workspaceId);
	if (!patches) return rows;
	return rows?.map((row) =>
		row.id === workspaceId ? Object.assign({ ...row }, ...patches) : row,
	);
}

/** Runs a list fetch; rows written since it began keep their cached version. */
export async function fetchHostList(
	client: QueryClient,
	key: QueryKey,
	load: () => Promise<HostWorkspaceRow[]>,
): Promise<HostWorkspaceRow[]> {
	const writes = writesFor(client, key);
	const startedAt = writes.clock;
	const served = await load();
	const cached = client.getQueryData<HostWorkspaceRow[]>(key);
	if (!cached) {
		// Writes that came before this first answer had no list to go in. Ask once
		// more, when this one is in the cache, for what it may have missed.
		if (writes.clock > startedAt) {
			setTimeout(
				() => void client.invalidateQueries({ queryKey: key, exact: true }),
				0,
			);
		}
		return [...writes.held.keys()].reduce(
			(rows, id) => keepHeldPatches(client, key, id, rows) ?? rows,
			served,
		);
	}

	const isNewer = (id: string) =>
		writes.held.has(id) || (writes.writtenAt.get(id) ?? 0) > startedAt;
	const cachedById = new Map(cached.map((row) => [row.id, row]));
	const servedIds = new Set(served.map((row) => row.id));
	return [
		...served.flatMap((row) => {
			if (!isNewer(row.id)) return [row];
			const newer = cachedById.get(row.id);
			if (!newer) return []; // deleted since the fetch began
			// Live updates don't say whether the worktree exists; only lists do.
			return [{ ...newer, worktreeExists: row.worktreeExists }];
		}),
		// Created since the fetch began.
		...cached.filter((row) => !servedIds.has(row.id) && isNewer(row.id)),
	];
}
