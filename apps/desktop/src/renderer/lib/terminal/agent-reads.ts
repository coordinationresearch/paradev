import { agentRunState } from "@superset/shared/agent-status";
import type { SavedCopyAgent } from "shared/types/saved-copies";
import type { ReadUpTo } from "shared/types/waiting-messages";

/**
 * How long after a hidden terminal's last output its agent's Stop can reach
 * this app: the hook runs after the reply, and the app then asks again. Short,
 * since a Mac can also hold a hidden terminal's output back.
 */
const STOP_TRAILS_MS = 3_000;

interface Binding {
	agentSessionId?: string;
	lastEventAt: number;
	lastEventType: string;
}

const isSameEvent = (a: SavedCopyAgent, b: SavedCopyAgent) =>
	a.sessionId === b.sessionId &&
	a.lastEventAt === b.lastEventAt &&
	a.isOver === b.isOver;

/** What this app knows of the agent after its Mac listed it `now`. */
export function nextAgentRead(
	before: SavedCopyAgent | null | undefined,
	binding: Binding,
	now: number,
): SavedCopyAgent {
	const runState = agentRunState(binding.lastEventType);
	const next: SavedCopyAgent = {
		sessionId: binding.agentSessionId ?? null,
		lastEventAt: binding.lastEventAt,
		isOver: runState === "idle" || runState === "starting",
		openedAt: now,
		seenAt: now,
	};
	if (!before) return next;
	if (isSameEvent(before, next)) return before;
	if (before.sessionId !== next.sessionId) return next;
	if (!before.isOver) return { ...next, openedAt: before.openedAt };
	// A stop hook that sends a turn back reports no start, only a second end.
	return next.isOver ? { ...next, openedAt: before.seenAt } : next;
}

/** Of two records, the one that saw the same event first; `ours` otherwise. */
export function earlierAgentRead(
	ours: SavedCopyAgent | null,
	stored: SavedCopyAgent | null,
): SavedCopyAgent | null {
	return ours && stored && isSameEvent(ours, stored) ? stored : ours;
}

/**
 * The event that ended the reply a copy shows, in its Mac's time, or null when
 * the copy may miss some of it. Only this Mac's clock is compared here, and
 * the agent's Mac compares only its own.
 */
export function readUpTo(
	agent: SavedCopyAgent | null | undefined,
	copyAt: number,
): number | null {
	if (!agent?.isOver) return null;
	const isCovered =
		agent.openedAt <= copyAt && agent.seenAt <= copyAt + STOP_TRAILS_MS;
	return isCovered ? agent.lastEventAt : null;
}

/**
 * What the user had read when the user sent from the chat of `sessionId`, or undefined when
 * this isn't known to be that session. `copyAt` is null for the live session.
 */
export function readForChat(
	agent: SavedCopyAgent | null | undefined,
	sessionId: string | undefined,
	copyAt: number | null,
): ReadUpTo | undefined {
	if (!agent || !sessionId || agent.sessionId !== sessionId) return undefined;
	if (copyAt !== null) return readUpTo(agent, copyAt);
	return agent.isOver ? agent.lastEventAt : "live";
}
