import { useEffect, useState } from "react";
import { type FleetSend, useFleetAsksStore } from "../../../../utils/fleetAsks";

/** The agent has the answer a moment before the screen shows that it started. */
const STARTS_MS = 1_000;

interface Sent {
	send: FleetSend;
	/** `new` until it's known whether the box had it. Out of the box it's `gone` for good. */
	where: "new" | "box" | "line" | "gone";
}

/**
 * The answer the user sent from a place. One the user sent from the box stays there until
 * the agent takes the box away, the user types, or the agent has had time to start.
 */
export function useSentAnswer(place: string | null) {
	const sending = useFleetAsksStore((state) =>
		place === null ? undefined : state.sending.get(place),
	);
	const isMissed = useFleetAsksStore(
		(state) => place !== null && state.missed.has(place),
	);
	const [held, setHeld] = useState<(Sent & { place: string | null }) | null>(
		null,
	);
	let sent = held;
	if (sending) {
		if (held?.send !== sending) sent = { place, send: sending, where: "new" };
	} else if (isMissed || held?.place !== place) {
		sent = null;
	}
	if (sent !== held) setHeld(sent);

	const isIn = sending === undefined;
	useEffect(() => {
		if (!isIn) return;
		const timer = setTimeout(() => setHeld(null), STARTS_MS);
		return () => clearTimeout(timer);
	}, [isIn]);

	const where = sent?.where;
	return {
		/** Its words, while they belong in the box. */
		text:
			sent && (where === "new" || where === "box") ? sent.send.pick.text : null,
		/** It's on its way, and the box never had it or has no room for it. */
		isInLine: sending !== undefined && where === "line",
		/** The box has no room for it. */
		toLine: () => sent && setHeld({ ...sent, where: "line" }),
		/** Called as the strip is drawn, with whether the box shows it. */
		drawn: (isInBox: boolean) => {
			if (!sent) return;
			const next =
				where === "new"
					? isInBox
						? "box"
						: "line"
					: where === "box" && !isInBox
						? "gone"
						: where;
			if (next && next !== where) setHeld({ ...sent, where: next });
		},
	};
}
