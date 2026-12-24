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
	buffer: string;
}

/** A copy over this many bytes is saved again with less scrollback. */
export const SAVED_COPY_MAX_BYTES = 2_000_000;

export const WRITE_COPY_NOW_CHANNEL = "saved-copies:write-now";
