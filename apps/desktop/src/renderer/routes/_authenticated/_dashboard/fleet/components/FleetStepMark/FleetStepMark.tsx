import { cn } from "@superset/ui/utils";
import { useRowSection } from "../../utils/openMark";
import { useRowPlacesStore } from "../../utils/rowPlaces";
import { stepEdgeOf } from "../../utils/stepSpot";

/** The blue line on a row's edge where ⌘↑ and ⌘↓ go on from, once the open session's row has moved away. */
export function FleetStepMark({ workspaceId }: { workspaceId: string }) {
	const section = useRowSection();
	const edge = useRowPlacesStore((state) =>
		stepEdgeOf(state, section, workspaceId),
	);
	if (!edge) return null;
	return (
		<span
			aria-hidden
			data-fleet-step-mark={edge}
			className={cn(
				"pointer-events-none absolute inset-x-0 z-10 h-0.5 rounded-full bg-[var(--fleet-here)]",
				edge === "top" ? "top-0" : "bottom-0",
			)}
		/>
	);
}
