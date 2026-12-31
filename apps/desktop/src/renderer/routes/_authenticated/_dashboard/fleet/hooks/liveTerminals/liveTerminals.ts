import {
	type HostLive,
	nextReading,
	type Reading,
} from "../../utils/deadPanes";

/** Readings are kept by age, so frequent reads can't push out the 90 s a close needs. */
const KEEP_READINGS_MS = 15 * 60_000;
const MAX_READINGS = 200;
const KEEP_EXITS_MS = 30 * 60_000;
const NO_READINGS: readonly Reading[] = [];

interface Host {
	readings: Reading[];
	listed: Set<string>;
	exits: Map<string, number>;
	/** The connection's open time, null while it isn't open. */
	connectedAt: number | null;
}

/**
 * What each Mac's `terminal.list` said, shared by the close pass, the held
 * panes and the front-tab decision. One store per window, outside React.
 */
export function createLiveTerminals() {
	const hosts = new Map<string, Host>();
	const listeners = new Set<() => void>();
	let view: ReadonlyMap<string, HostLive> = new Map();

	const host = (hostId: string): Host => {
		let found = hosts.get(hostId);
		if (!found) {
			found = {
				readings: [],
				listed: new Set(),
				exits: new Map(),
				connectedAt: null,
			};
			hosts.set(hostId, found);
		}
		return found;
	};

	const changed = () => {
		view = new Map(
			[...hosts].map(([id, h]) => [
				id,
				{
					readings: h.readings,
					listed: h.listed,
					exits: h.exits,
					connectedAt: h.connectedAt,
				},
			]),
		);
		for (const listener of listeners) listener();
	};

	return {
		/** A host's connection opened (with its open time) or went down (null). */
		setConnection(hostId: string, connectedAt: number | null): void {
			const h = host(hostId);
			if (h.connectedAt === connectedAt) return;
			h.connectedAt = connectedAt;
			changed();
		},

		connectedAt(hostId: string): number | null {
			return hosts.get(hostId)?.connectedAt ?? null;
		},

		record(hostId: string, ids: ReadonlySet<string>, at: number): Reading {
			const h = host(hostId);
			const reading = nextReading({
				previous: h.readings[h.readings.length - 1],
				ids,
				at,
				connectedAt: h.connectedAt,
			});
			const sorted = [...h.readings, reading].sort((a, b) => a.at - b.at);
			const newest = (sorted[sorted.length - 1] as Reading).at;
			h.readings = sorted
				.filter((r) => newest - r.at <= KEEP_READINGS_MS)
				.slice(-MAX_READINGS);
			for (const id of ids) h.listed.add(id);
			for (const [id, exitAt] of h.exits) {
				// Listed after its exit: a new terminal under the same ID.
				if (at - exitAt > KEEP_EXITS_MS || (ids.has(id) && at >= exitAt)) {
					h.exits.delete(id);
				}
			}
			changed();
			return reading;
		},

		exit(hostId: string, terminalId: string, at: number): void {
			host(hostId).exits.set(terminalId, at);
			changed();
		},

		hosts(): ReadonlyMap<string, HostLive> {
			return view;
		},

		/** A new array after each reading, so it can be a React snapshot. */
		readings(hostId: string): readonly Reading[] {
			return hosts.get(hostId)?.readings ?? NO_READINGS;
		},

		subscribe(listener: () => void): () => void {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
	};
}

export type LiveTerminals = ReturnType<typeof createLiveTerminals>;

export const liveTerminals = createLiveTerminals();
