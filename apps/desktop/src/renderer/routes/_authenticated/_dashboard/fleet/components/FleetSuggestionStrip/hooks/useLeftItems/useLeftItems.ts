import { useMemo, useSyncExternalStore } from "react";
import { liveTerminals } from "../../../../hooks/liveTerminals";
import { isTerminalGone } from "../../../../utils/deadPanes";
import type { FleetActionItems } from "../../../../utils/fleetActions";

/** The IDs of the items whose terminal is gone from its Mac. */
export function useLeftItems(
	hostId: string | null,
	items: FleetActionItems,
): ReadonlySet<string> {
	// A string, so a reading that changes nothing draws nothing.
	const gone = useSyncExternalStore(liveTerminals.subscribe, () => {
		const host = hostId && liveTerminals.hosts().get(hostId);
		if (!host) return "[]";
		const ids = items
			.filter(
				({ terminal, askedAt }) =>
					terminal !== undefined &&
					askedAt !== undefined &&
					isTerminalGone(host, terminal, askedAt),
			)
			.map(({ id }) => id);
		return JSON.stringify(ids);
	});
	return useMemo(() => new Set<string>(JSON.parse(gone)), [gone]);
}
