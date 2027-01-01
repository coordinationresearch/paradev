import { useEffect, useState } from "react";
import { fleetPageClient } from "renderer/routes/_authenticated/_dashboard/fleet/utils/fleetPageClient";
import { isStaleCopy } from "renderer/routes/_authenticated/_dashboard/fleet/utils/fleetPageSession";

const REREAD_MS = 20_000;

/** When this Mac's private pages were last known to be current, once that is over three minutes ago. */
export function usePagesBehind(hasPages: boolean): number | null {
	const [behindSince, setBehindSince] = useState<number | null>(null);
	useEffect(() => {
		if (!hasPages) {
			setBehindSince(null);
			return;
		}
		let isGone = false;
		const look = async () => {
			const status = await fleetPageClient.status();
			if (isGone || (!status.on && status.noAnswer)) return;
			const now = Date.now();
			const age = status.on ? status.ageS : null;
			const asOf = age === null ? null : now - age * 1000;
			setBehindSince(asOf !== null && isStaleCopy(asOf, now) ? asOf : null);
		};
		void look();
		const timer = setInterval(() => void look(), REREAD_MS);
		return () => {
			isGone = true;
			clearInterval(timer);
		};
	}, [hasPages]);
	return behindSince;
}
