import { agentStatusFromEvent } from "@superset/shared/agent-status";
import type { TerminalAgentBinding } from "renderer/hooks/host-service/useTerminalAgentBindings";
import { hasChatView } from "../terminalView";
import type { AheadSession } from "./createChatsAhead";

/** Fewer than the kept chats, so reading ahead never drops one it just read. */
const MOST = 160;

/** The sessions with a chat: the last to stop first, then the working ones, which are read again only when they stop. */
export function sessionsAhead(
	workspaces: ReadonlyMap<
		string,
		{ bindings: ReadonlyMap<string, TerminalAgentBinding> }
	>,
	hostUrlOf: (workspaceId: string) => string | null,
	most = MOST,
): AheadSession[] {
	const sessions: AheadSession[] = [];
	for (const [workspaceId, { bindings }] of workspaces) {
		const hostUrl = hostUrlOf(workspaceId);
		if (!hostUrl) continue;
		for (const agent of bindings.values()) {
			if (!hasChatView(agent)) continue;
			const { terminalId, lastEventAt, lastEventType } = agent;
			const isWorking = agentStatusFromEvent(lastEventType) === "working";
			const version = isWorking ? 0 : lastEventAt;
			sessions.push({ hostUrl, workspaceId, terminalId, version });
		}
	}
	return sessions.sort((a, b) => b.version - a.version).slice(0, most);
}
