import { useCommandState } from "@superset/ui/command";
import type { FleetMessageHits } from "../../hooks/useFleetMessageHits";

export const READING_MESSAGES = "Reading messages…";

/** Under the palette's results: the Macs whose messages weren't searched. */
export function FleetMessageNote({
	messages: { failed, reading },
}: {
	messages: FleetMessageHits;
}) {
	// With nothing listed, the empty list itself says it's still reading.
	const isEmpty = useCommandState((state) => state.filtered.count === 0);
	if (reading ? isEmpty : failed.length === 0) return null;
	return (
		<p className="px-4 pt-1 pb-2 text-[11.5px] text-muted-foreground">
			{reading
				? READING_MESSAGES
				: `${failed.join(", ")}: couldn't read new messages, so some may be missing.`}
		</p>
	);
}
