interface Session {
	terminalId: string;
	createdAt: number;
	exited: boolean;
}
interface Binding {
	terminalId: string;
	lastEventAt: number;
	endedAt?: number | null;
}

/** Outlives the grid, so a workspace shows the same terminal when the user comes back. */
export const gridPicks = new Map<string, string | null>();

/** The agent heard from last among live bindings that `isLive` accepts. */
function liveAgentTerminal(
	bindings: Iterable<Binding>,
	isLive: (terminalId: string) => boolean = () => true,
): string | null {
	let agent: Binding | null = null;
	for (const binding of bindings) {
		if (binding.endedAt != null || !isLive(binding.terminalId)) continue;
		if (!agent || binding.lastEventAt > agent.lastEventAt) agent = binding;
	}
	return agent?.terminalId ?? null;
}

/**
 * The terminal a tile shows: the live agent heard from last, else the oldest
 * live session, the one the workspace page opens first. A live pick stays, so
 * a second agent in the workspace doesn't swap the screen the user is reading.
 */
export function pickTerminal({
	current,
	sessions,
	bindings,
}: {
	current: string | null;
	sessions: readonly Session[];
	bindings: Iterable<Binding>;
}): string | null {
	const live = sessions.filter((session) => !session.exited);
	const liveIds = new Set(live.map((session) => session.terminalId));
	if (current !== null && liveIds.has(current)) return current;

	const agent = liveAgentTerminal(bindings, (id) => liveIds.has(id));
	if (agent) return agent;

	let oldest: Session | null = null;
	for (const session of live) {
		if (!oldest || session.createdAt < oldest.createdAt) oldest = session;
	}
	return oldest?.terminalId ?? null;
}
