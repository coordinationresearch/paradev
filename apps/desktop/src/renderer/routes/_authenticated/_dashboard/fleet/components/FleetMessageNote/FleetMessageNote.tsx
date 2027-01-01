import type { FleetMessageHits } from "../../hooks/useFleetMessageHits";

/** What the palette says while it lists nothing and a Mac is still being read. */
export const READING_MESSAGES = "Reading messages…";

/**
 * Under the palette's results: the Macs whose messages weren't searched. One
 * that is only slow isn't named: its first read can take 20 seconds, and its
 * matches join the list when it answers.
 */
export function FleetMessageNote({
	messages: { failed, reading },
}: {
	messages: FleetMessageHits;
}) {
	if (reading || failed.length === 0) return null;
	return (
		<p className="px-5 pt-1 pb-3 text-[11.5px] text-muted-foreground">
			{failed.join(", ")}: couldn't read new messages, so some may be missing.
		</p>
	);
}
