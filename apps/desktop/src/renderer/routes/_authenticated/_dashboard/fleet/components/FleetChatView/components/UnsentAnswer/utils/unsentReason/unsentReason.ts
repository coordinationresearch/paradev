import type { FleetMiss } from "../../../../../../utils/fleetAsks";

/** How Fleet's launcher says that the agent went past the question. */
const MOVED_ON = new Set([
	"The screen changed",
	"The question changed",
	"The agent is working again",
	"That question is no longer open",
]);

/** Why the answer didn't go, as a sentence, or null when nothing says. */
export function unsentReason(
	{ why, uncertain }: FleetMiss,
	says: { movedOn: string; look: string },
): string | null {
	if (!why) return uncertain ? says.look : null;
	if (!uncertain && MOVED_ON.has(why)) return says.movedOn;
	return /[.!?…]$/.test(why) ? why : `${why}.`;
}
