/** A Mac back sooner than this needs no box. Keys typed meanwhile move into it. */
const AWAY_MS = 3_000;

/** A connected Mac is slow, not away, and its chat takes messages meanwhile. */
const SLOW_MS = 10_000;

/** How long a pane waits for its Mac before the message box takes over. */
export function boxAfterMs({
	isConnected,
	showsChat,
}: {
	isConnected: boolean;
	showsChat: boolean;
}): number {
	return isConnected && showsChat ? SLOW_MS : AWAY_MS;
}
