import { readHost } from "../liveTerminals";

/** A request older than this no longer holds up the next one. Its answer still counts. */
const PATIENCE_MS = 5_000;

interface Waiter {
	/** Only a reading started since then can release this pane. */
	since: number;
	/** The pause between a request settling and the next one. */
	everyMs: number;
}

interface HeldHost {
	url: string;
	waiters: Set<Waiter>;
	askedAt: number;
	timer: ReturnType<typeof setTimeout> | undefined;
	turn: number;
}

/** Reads each Mac on behalf of all its held panes, and only while one waits. */
export function createHeldHosts(
	read: (
		hostId: string,
		hostUrl: string,
		options: { startedAfter: number },
	) => Promise<unknown>,
) {
	const hosts = new Map<string, HeldHost>();

	const ask = (hostId: string, host: HeldHost, startedAfter: number) => {
		clearTimeout(host.timer);
		const turn = ++host.turn;
		host.askedAt = Date.now();
		const settled = () => {
			if (host.turn !== turn) return;
			host.turn++;
			clearTimeout(host.timer);
			const pause = Math.min(...[...host.waiters].map((w) => w.everyMs));
			host.timer = setTimeout(() => ask(hostId, host, Date.now()), pause);
		};
		host.timer = setTimeout(settled, PATIENCE_MS);
		void read(hostId, host.url, { startedAfter }).then(settled, settled);
	};

	return {
		wait(hostId: string, hostUrl: string, waiter: Waiter): () => void {
			const known = hosts.get(hostId);
			const host: HeldHost = known ?? {
				url: hostUrl,
				waiters: new Set(),
				askedAt: Number.NEGATIVE_INFINITY,
				timer: undefined,
				turn: 0,
			};
			hosts.set(hostId, host);
			host.waiters.add(waiter);
			if (host.url !== hostUrl || waiter.since > host.askedAt) {
				host.url = hostUrl;
				ask(hostId, host, waiter.since);
			}
			return () => {
				host.waiters.delete(waiter);
				if (host.waiters.size > 0) return;
				host.turn++;
				clearTimeout(host.timer);
				hosts.delete(hostId);
			};
		},
	};
}

export const heldHosts = createHeldHosts(readHost);
