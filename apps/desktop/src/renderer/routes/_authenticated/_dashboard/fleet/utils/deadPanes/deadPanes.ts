/** One answer to a host-wide `terminal.list`: the terminals live on that Mac. */
export interface Reading {
	/** When the request went out, this Mac's clock. */
	at: number;
	ids: ReadonlySet<string>;
	/** When the connection the reading came over opened; null while it isn't open. */
	connectedAt: number | null;
	/** Under half the terminals of the reading before it, on the same connection. */
	dropped: boolean;
	/**
	 * The host may have answered from memory because its pty-daemon didn't:
	 * a dropped reading, or the one after it. It never counts toward a close.
	 */
	suspect: boolean;
}

/** What the fork knows about one Mac's terminals. */
export interface HostLive {
	/** Oldest first. */
	readings: readonly Reading[];
	/** Every terminal a reading has listed since the app started. */
	listed: ReadonlySet<string>;
	/** Terminals the host announced an exit for, with when it was heard. */
	exits: ReadonlyMap<string, number>;
	/** When the host's current connection opened; null while it isn't open. */
	connectedAt: number | null;
}

export interface TerminalPaneRef {
	workspaceId: string;
	hostId: string;
	paneId: string;
	terminalId: string;
	/**
	 * In the layout the workspace opened with, or in a workspace that isn't
	 * open. False for a pane made since, which may not be listed until its
	 * first attach creates its terminal.
	 */
	saved: boolean;
}

export interface DeadPaneRules {
	deadGraceMs: number;
	hostSettleMs: number;
}

/** The reading that follows `previous` from the same host. */
export function nextReading({
	previous,
	ids,
	at,
	connectedAt,
}: {
	previous: Reading | undefined;
	ids: ReadonlySet<string>;
	at: number;
	connectedAt: number | null;
}): Reading {
	const sameConnection =
		previous !== undefined &&
		connectedAt !== null &&
		previous.connectedAt === connectedAt;
	const dropped =
		sameConnection && ids.size < (previous as Reading).ids.size / 2;
	return {
		at,
		ids,
		connectedAt,
		dropped,
		suspect: dropped || (sameConnection && (previous as Reading).dropped),
	};
}

function counts(reading: Reading, rules: DeadPaneRules): boolean {
	return (
		!reading.suspect &&
		reading.connectedAt !== null &&
		reading.at - reading.connectedAt >= rules.hostSettleMs
	);
}

/**
 * The exit closes the pane once a trusted reading taken after it misses the
 * terminal. A reading after the exit that lists it voids the exit: a new
 * terminal took the same ID.
 */
function exitCloses(host: HostLive, terminalId: string): boolean {
	const exitAt = host.exits.get(terminalId);
	if (exitAt === undefined) return false;
	const after = host.readings.filter((reading) => reading.at >= exitAt);
	if (after.some((reading) => reading.ids.has(terminalId))) return false;
	return after.some(
		(reading) => !reading.suspect && reading.connectedAt !== null,
	);
}

function missesClose(
	host: HostLive,
	pane: TerminalPaneRef,
	rules: DeadPaneRules,
): boolean {
	if (!pane.saved && !host.listed.has(pane.terminalId)) return false;
	// Only the current connection's readings count, so misses from before a
	// reconnect never close, even before the new connection's first reading.
	const { connectedAt } = host;
	if (connectedAt === null) return false;
	let first: number | null = null;
	let last: number | null = null;
	for (let i = host.readings.length - 1; i >= 0; i--) {
		const reading = host.readings[i] as Reading;
		if (reading.connectedAt !== connectedAt) break;
		if (reading.ids.has(pane.terminalId)) break;
		if (!counts(reading, rules)) continue;
		last ??= reading.at;
		first = reading.at;
	}
	return first !== null && last !== null && last - first >= rules.deadGraceMs;
}

/**
 * The panes whose terminal is gone: the host announced its exit
 * and a later reading agrees, or two counting readings at least `deadGraceMs`
 * apart, with none listing it since, both miss it. A pane the user is looking at
 * stays until the user looks away, and a host with no reading closes nothing.
 */
export function panesToClose({
	panes,
	hosts,
	lookedAt,
	rules,
}: {
	panes: readonly TerminalPaneRef[];
	hosts: ReadonlyMap<string, HostLive>;
	lookedAt: ReadonlySet<string>;
	rules: DeadPaneRules;
}): TerminalPaneRef[] {
	return panes.filter((pane) => {
		if (lookedAt.has(pane.paneId)) return false;
		const host = hosts.get(pane.hostId);
		if (!host || host.readings.length === 0) return false;
		return exitCloses(host, pane.terminalId) || missesClose(host, pane, rules);
	});
}

/**
 * Whether the current connection's newest reading, taken after `since`, misses
 * the terminal. Too weak to close a pane by.
 */
export function isTerminalGone(
	{ readings, connectedAt }: Pick<HostLive, "readings" | "connectedAt">,
	terminalId: string,
	since: number,
): boolean {
	const newest = readings.at(-1);
	return (
		newest !== undefined &&
		connectedAt !== null &&
		newest.connectedAt === connectedAt &&
		newest.at > since &&
		!newest.suspect &&
		!newest.ids.has(terminalId)
	);
}

export type PaneHold = "attach" | "ended" | "waiting";

/** The pause between a held pane's reads while none since it mounted answered. */
export const HELD_WAITING_POLL_MS = 2_000;
/** While it shows ended on a host no background reading covers (a cloud one). */
export const HELD_UNCOVERED_POLL_MS = 30_000;

/**
 * How often a held pane reads its host itself, or null when it doesn't:
 * attached, or ended on a host the background readings cover.
 */
export function heldPollMs({
	attached,
	hold,
	covered,
}: {
	attached: boolean;
	hold: PaneHold;
	covered: boolean;
}): number | null {
	if (attached || hold === "attach") return null;
	if (hold === "waiting") return HELD_WAITING_POLL_MS;
	return covered ? null : HELD_UNCOVERED_POLL_MS;
}

/**
 * Whether a terminal pane may attach ("Held"). Attaching a pane
 * whose terminal the host lost makes the host start a fresh shell under the
 * old id, so a saved pane attaches only on a reading taken after it mounted
 * that lists its terminal, and waits while there is none. A pane made since
 * the workspace opened, or one whose terminal this window already attached,
 * attaches at once.
 */
export function paneHold({
	terminalId,
	saved,
	warm,
	mountedAt,
	readings,
}: {
	terminalId: string;
	saved: boolean;
	warm: boolean;
	mountedAt: number;
	readings: readonly Pick<Reading, "at" | "ids">[];
}): PaneHold {
	if (warm || !saved) return "attach";
	let newest: Pick<Reading, "at" | "ids"> | null = null;
	for (const reading of readings) {
		if (reading.at < mountedAt) continue;
		if (!newest || reading.at >= newest.at) newest = reading;
	}
	if (!newest) return "waiting";
	return newest.ids.has(terminalId) ? "attach" : "ended";
}
