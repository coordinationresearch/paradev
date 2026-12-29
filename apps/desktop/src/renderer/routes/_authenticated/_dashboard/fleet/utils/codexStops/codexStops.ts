import type { SessionSnapshot } from "@superset/chat/core";

/** An Esc soon after a message to Codex. The times are this Mac's. */
export interface CodexStop {
	text: string;
	/** When the send began and ended. */
	from: number;
	sentAt: number;
	/** When the Esc began and ended. */
	stopAt: number;
	stoppedAt: number;
}

/** How far apart the clocks of two Macs may be. */
const CLOCKS_MS = 1_000;
const KEPT = 5;
/** By terminal, so they outlive the view. */
const stops = new Map<string, CodexStop[]>();

export function rememberStop(terminalId: string, stop: CodexStop) {
	stops.set(terminalId, [
		...(stops.get(terminalId) ?? []).slice(1 - KEPT),
		stop,
	]);
}

/**
 * Codex writes no message for a turn stopped in its first second. It can take
 * seconds to stop, so the turn is the first that began before the Esc ended.
 */
function wasDropped(
	{ turns, items }: SessionSnapshot,
	{ from, stopAt, stoppedAt }: CodexStop,
): boolean {
	const [turn] = [...turns.values()]
		.filter(
			({ status, startedAtMs, completedAtMs = Number.POSITIVE_INFINITY }) =>
				status !== "completed" &&
				startedAtMs > from - CLOCKS_MS &&
				startedAtMs < stoppedAt + CLOCKS_MS &&
				completedAtMs > stopAt - CLOCKS_MS,
		)
		.sort((a, b) => a.startedAtMs - b.startedAtMs);
	return (
		turn?.status === "interrupted" &&
		![...items.values()].some(
			({ turnId, item }) => turnId === turn.id && item.kind === "user_message",
		)
	);
}

/** The messages Codex didn't keep, newest first. Each comes back once. */
export function takeDropped(
	terminalId: string,
	snapshot: SessionSnapshot | undefined,
): CodexStop[] {
	const open = stops.get(terminalId);
	if (!open || !snapshot) return [];
	const dropped = open.filter((stop) => wasDropped(snapshot, stop));
	stops.set(
		terminalId,
		open.filter((stop) => !dropped.includes(stop)),
	);
	return dropped.reverse();
}
