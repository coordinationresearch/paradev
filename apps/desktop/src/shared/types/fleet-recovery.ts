/** How a session's continuing on another Mac stands. */
export interface FleetRecovered {
	/** "refused" never took the session, "failed" began and stopped. */
	state: "starting" | "live" | "failed" | "refused";
	/** The Mac it goes to; null until one is picked. */
	mac: string | null;
	/** Its new workspace there; null until it's made. */
	workspaceId: string | null;
	why: string | null;
}

/** What the copies on other Macs have of one session. */
export interface FleetRecoverySession {
	isCodex: boolean;
	can: "yes" | "partly" | "no" | "unknown";
	/** Whether a copy was found, however old. */
	hasCopy: boolean;
	hasFiles: boolean;
	missingMinutes: number | null;
	why: string | null;
	recovered: FleetRecovered | null;
}

/** What Fleet's `recover status` says of one Mac. */
export interface FleetRecovery {
	readAt: number;
	/** When Fleet last read that Mac; null while it still does. */
	goneSince: number | null;
	/** Why nothing can start now. */
	whyNot: string | null;
	sessions: Record<string, FleetRecoverySession>;
}

export interface FleetRecoveryAnswer {
	/** The last good reading, when it's recent. */
	reading: FleetRecovery | null;
	/** Why there is none. */
	why: string | null;
}
