import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { liveTerminals } from "./liveTerminals";

/** A request on a dead link never settles by itself. */
const GIVE_UP_MS = 30_000;

const inFlight = new Map<
	string,
	{ url: string; at: number; read: Promise<boolean> }
>();

/**
 * Reads every live terminal on one Mac and records it, timed by when the
 * request went out. True when the host answered. A call shares the host's
 * read in flight when that read started at or after `startedAfter`; a held
 * pane passes its mount time, since only a reading taken after it mounted
 * may decide it.
 */
export function readHost(
	hostId: string,
	hostUrl: string,
	{ startedAfter = 0 }: { startedAfter?: number } = {},
): Promise<boolean> {
	const running = inFlight.get(hostId);
	if (running?.url === hostUrl && running.at >= startedAfter) {
		return running.read;
	}
	const at = Date.now();
	const read = getHostServiceClientByUrl(hostUrl)
		.terminal.list.query({}, { signal: AbortSignal.timeout(GIVE_UP_MS) })
		.then(({ sessions }) => {
			const ids = new Set(
				sessions.filter((s) => !s.exited).map((s) => s.terminalId),
			);
			liveTerminals.record(hostId, ids, at);
			return true;
		})
		.catch(() => false)
		.finally(() => {
			if (inFlight.get(hostId)?.read === read) inFlight.delete(hostId);
		});
	inFlight.set(hostId, { url: hostUrl, at, read });
	return read;
}
