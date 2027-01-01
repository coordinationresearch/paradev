/** Whose message it is. */
export interface WaitingTarget {
	terminalId: string;
	workspaceId: string;
	hostId: string;
	/** The agent session the user read; null when the copy didn't say. */
	sessionId: string | null;
}

/** Why a message wasn't sent by itself. "in-doubt": the link died as it went. */
export type NotSent =
	| "moved-on"
	| "unread"
	| "asking"
	| "closed"
	| "in-doubt"
	| "refused";

/**
 * What the user had read when the user pressed Return: the event that ended the reply, in
 * its Mac's time, "live" for the session itself, or null when the copy may
 * miss the agent's last reply.
 */
export type ReadUpTo = number | "live" | null;

export interface WaitingMessage extends WaitingTarget {
	text: string;
	status: "writing" | "waiting" | "sending" | "held";
	read: ReadUpTo;
	/** Changes with every change. */
	rev: number;
	changedAt: number;
	why?: NotSent;
	/** The Mac's own words, when it refused. */
	detail?: string;
	/** The user closed its notice, or archived its session since, so no window shows it again. */
	isNoticed?: boolean;
}

export type SendOutcome =
	| { status: "sent" }
	| { status: "waiting" }
	| { status: "held"; why: NotSent; detail?: string };

/** "behind": the terminal has another one. "unsaved": the disk refused it. */
export type Queued = "queued" | "behind" | "unsaved";

export interface WaitingMessagesNow {
	/** By terminal id. */
	messages: Record<string, WaitingMessage>;
	/** False when they couldn't be written to disk, so a quit loses them. */
	isKept: boolean;
}

/** A message is typed, or pasted from a log. */
export const WAITING_MESSAGE_MAX_CHARS = 50_000;
