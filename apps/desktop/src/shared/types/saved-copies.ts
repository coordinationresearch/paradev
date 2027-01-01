/** Fleet: what a terminal last showed, kept on this Mac to open it at once. */
export interface SavedTerminalCopy {
	terminalId: string;
	/** Empty until the pane knows them. A copy with no owner still ages out. */
	hostId: string;
	workspaceId: string;
	/** When the contents were last known to be current. */
	currentAt: number;
	cols: number;
	rows: number;
	/** How far the contents got in the host's output, when that is known. */
	anchor: { epoch: string; seq: number } | null;
	/** Whether the contents were exactly the host's up to the anchor. */
	proven: boolean;
	/** The agent in it, null for a shell. Left out while nobody knows. */
	agent?: SavedCopyAgent | null;
	buffer: string;
}

/** The agent's last event, as this app heard of it (agent-reads.ts). */
export interface SavedCopyAgent {
	sessionId: string | null;
	/** By its own Mac's clock. */
	lastEventAt: number;
	/** The turn is over, and nothing waits on a choice. */
	isOver: boolean;
	/** When this app first saw the turn, and the event, by this Mac's clock. */
	openedAt: number;
	seenAt: number;
}

/** A copy over this many bytes is saved again with less scrollback. */
export const SAVED_COPY_MAX_BYTES = 2_000_000;

export const WRITE_COPY_NOW_CHANNEL = "saved-copies:write-now";
