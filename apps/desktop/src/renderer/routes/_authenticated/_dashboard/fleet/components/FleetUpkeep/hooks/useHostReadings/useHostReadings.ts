import type { HostConnectionStatus } from "@superset/workspace-client";
import { useEffect } from "react";
import { getHostEventBus } from "renderer/lib/host-event-bus";
import { liveTerminals, readHost } from "../../../../hooks/liveTerminals";
import { tidyRules } from "../../../../utils/tidyRules";

export interface ReadHost {
	hostId: string;
	hostUrl: string;
}

const LISTED_SETTLE_MS = 1_000;
const AFTER_EXIT_MS = 500;

/**
 * Keeps each Mac's live list fresh: read when its connection opens, every
 * `reread`, shortly after a terminal is listed, and at once after an exit.
 */
export function useHostReadings(hosts: readonly ReadHost[]): void {
	useEffect(() => {
		const stops = hosts.map(({ hostId, hostUrl }) => {
			const bus = getHostEventBus(hostUrl);
			const timers = new Set<ReturnType<typeof setTimeout>>();
			const later = (ms: number, startedAfter: number) => {
				const timer = setTimeout(() => {
					timers.delete(timer);
					void readHost(hostId, hostUrl, { startedAfter });
				}, ms);
				timers.add(timer);
			};
			let openSince: number | null = null;
			const onStatus = (status: HostConnectionStatus) => {
				const since = status.state === "open" ? status.since : null;
				liveTerminals.setConnection(hostId, since);
				if (since !== null && since !== openSince) {
					void readHost(hostId, hostUrl, { startedAfter: Date.now() });
				}
				openSince = since;
			};
			onStatus(bus.getConnectionStatus());
			const offStatus = bus.subscribeConnectionStatus(onStatus);
			let listedTimer: ReturnType<typeof setTimeout> | null = null;
			const offLifecycle = bus.on("terminal:lifecycle", "*", (_id, event) => {
				if (event.eventType === "exit") {
					const exitAt = Date.now();
					liveTerminals.exit(hostId, event.terminalId, exitAt);
					later(AFTER_EXIT_MS, exitAt);
				} else if (event.eventType === "listed") {
					if (listedTimer) clearTimeout(listedTimer);
					listedTimer = setTimeout(
						() => void readHost(hostId, hostUrl),
						LISTED_SETTLE_MS,
					);
				}
			});
			let reread: ReturnType<typeof setTimeout>;
			const schedule = () => {
				reread = setTimeout(() => {
					void readHost(hostId, hostUrl);
					schedule();
				}, tidyRules().rereadMs);
			};
			schedule();
			return () => {
				offStatus();
				offLifecycle();
				clearTimeout(reread);
				if (listedTimer) clearTimeout(listedTimer);
				for (const timer of timers) clearTimeout(timer);
			};
		});
		return () => {
			for (const stop of stops) stop();
		};
	}, [hosts]);
}
