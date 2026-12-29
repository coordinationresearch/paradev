import type { FleetSaid } from "shared/types/fleet-said";

/** The hover card's width: wider where it holds several questions. */
export function fleetCardClass(
	hasStage: boolean,
	said: FleetSaid | null,
): string {
	if (!hasStage) return "w-80";
	return (said?.asks?.length ?? 0) > 1 ? "w-[380px] p-3" : "w-80 p-3";
}
