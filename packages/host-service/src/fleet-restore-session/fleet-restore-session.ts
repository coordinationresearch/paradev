import { desc, eq } from "drizzle-orm";
import type { HostDb } from "../db";
import { terminalAgentBindings, terminalSessions } from "../db/schema";
import { terminalLifecycleState } from "../terminal/lifecycle/lifecycle";
import { resolveHostAgentConfig } from "../terminal-agents/agent-config";
import { terminalHarnessSession } from "../terminal-agents/harness-session-ref";
import { hasHarnessSession } from "../terminal-agents/harness-sessions";
import type { TerminalAgentStore } from "../terminal-agents/store";

/** One crash or restart ends every terminal in a workspace within about this long. */
const SAME_DEATH_MS = 60_000;
/** Older sessions are only offered, and the empty screen has room for a few. */
const MAX_OLDER = 3;

export interface RestorableSession {
	terminalId: string;
	agentSessionId: string;
	agentLabel: string;
	endedAt: number;
	/** The workspace emptied by this death, and nobody has closed anything since. */
	diedLast: boolean;
}

/** Conversations with a live terminal or chat, in any workspace here. */
export function runningConversations(
	store: Pick<TerminalAgentStore, "list">,
): Set<string> {
	return new Set(
		store.list().flatMap(({ agentSessionId }) => agentSessionId ?? []),
	);
}

function hasConversation(db: HostDb, terminalId: string): boolean {
	const bound = terminalHarnessSession(db, terminalId);
	return !bound || hasHarnessSession(bound.ref) !== false;
}

/** When someone last closed a terminal here, or quit an agent. */
function lastClosedAt(db: HostDb, workspaceId: string): number {
	const closes = db
		.select({ terminal: terminalSessions, binding: terminalAgentBindings })
		.from(terminalSessions)
		.leftJoin(
			terminalAgentBindings,
			eq(terminalAgentBindings.terminalId, terminalSessions.id),
		)
		.where(eq(terminalSessions.originWorkspaceId, workspaceId))
		.all()
		.map(({ terminal, binding }) => {
			// A resume drops the dead terminal itself.
			if (binding?.endReason === "resumed") return 0;
			const quitAt =
				binding?.endReason === "detached" ? (binding.endedAt ?? 0) : 0;
			return Math.max(quitAt, terminal.disposeRequestedAt ?? 0);
		});
	return Math.max(0, ...closes);
}

/**
 * Fleet: the agent sessions that died under a workspace, newest first, for a
 * workspace with no tab left to resume them from. Only a session's newest run,
 * in any workspace, says what became of it, and a running one is left out.
 */
export function listRestorableSessions(
	db: HostDb,
	workspaceId: string,
	running: ReadonlySet<string>,
	holdsConversation: (terminalId: string) => boolean = (terminalId) =>
		hasConversation(db, terminalId),
): RestorableSession[] {
	const runs = db
		.select({ binding: terminalAgentBindings, terminal: terminalSessions })
		.from(terminalAgentBindings)
		.innerJoin(
			terminalSessions,
			eq(terminalAgentBindings.terminalId, terminalSessions.id),
		)
		.orderBy(desc(terminalAgentBindings.startedAt))
		.all();

	const seen = new Set<string>();
	const died = runs.flatMap(({ binding, terminal }) => {
		const { agentSessionId, endedAt, terminalId } = binding;
		if (!agentSessionId || seen.has(agentSessionId)) return [];
		seen.add(agentSessionId);
		if (binding.workspaceId !== workspaceId || running.has(agentSessionId))
			return [];
		if (endedAt === null || binding.endReason !== "terminal-exited") return [];
		// A terminal being closed is stamped first, and looks crashed until it is gone.
		if (terminalLifecycleState(terminal) === "disposed") return [];
		const config = resolveHostAgentConfig(
			db,
			binding.definitionId ?? binding.agentId,
		);
		if (!config || config.resumeArgs.length === 0) return [];
		if (binding.lastEventType === "Attached" && !holdsConversation(terminalId))
			return [];
		return [{ terminalId, agentSessionId, agentLabel: config.label, endedAt }];
	});
	if (died.length === 0) return [];

	const lastDiedAt = Math.max(...died.map(({ endedAt }) => endedAt));
	const closedAt = lastClosedAt(db, workspaceId);
	const sessions = died
		.map((session) => ({
			...session,
			diedLast:
				lastDiedAt - session.endedAt <= SAME_DEATH_MS &&
				closedAt <= session.endedAt,
		}))
		.sort((a, b) => b.endedAt - a.endedAt);
	return [
		...sessions.filter(({ diedLast }) => diedLast),
		...sessions.filter(({ diedLast }) => !diedLast).slice(0, MAX_OLDER),
	];
}
