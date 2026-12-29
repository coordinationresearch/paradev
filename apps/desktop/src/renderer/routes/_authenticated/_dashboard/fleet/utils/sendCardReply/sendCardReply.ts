import { sanitizePromptForPty } from "@superset/shared/agent-prompt-launch";
import type { HostServiceClient } from "renderer/lib/host-service-client";
import type { FleetSaid } from "shared/types/fleet-said";
import { useChatDraftsStore } from "../chatDrafts";
import { useFleetAsksStore } from "../fleetAsks";
import { useRecentSessionsStore } from "../recentSessions";

/** The part of a Mac's client a reply needs. */
interface Client {
	terminal: Pick<HostServiceClient["terminal"], "list" | "send">;
	terminalAgents: Pick<HostServiceClient["terminalAgents"], "listByWorkspace">;
}

interface Agent {
	terminalId: string;
	agentSessionId?: string;
}

/** The open agent that asked. With two open, only one the question names will do. */
function askingAgent(agents: readonly Agent[], session?: string): Agent {
	const asked = agents.find(
		({ agentSessionId }) => agentSessionId && session?.endsWith(agentSessionId),
	);
	if (asked) return asked;
	const [only, ...others] = agents;
	if (!only) throw new Error("No agent is open in this session");
	if (others.length > 0) {
		throw new Error("Several agents are open here, so answer in the chat");
	}
	if (session) {
		throw new Error("The agent that asked is closed");
	}
	return only;
}

/**
 * Types the user's answer into the agent that asked, once it's sure the session still
 * waits on what the card showed. The card can be 15 seconds old and a Yes waits
 * 3 more, so without the check it could answer a newer question. The session is
 * read last, right before it's typed, and the Mac itself refuses a shell or a
 * permission choice.
 */
export async function sendCardReply({
	workspaceId,
	text,
	shown,
	readSaid,
	client,
}: {
	workspaceId: string;
	text: string;
	/** What the card said when the user answered. */
	shown: Pick<FleetSaid, "kind" | "at" | "session">;
	readSaid: () => Promise<Record<string, FleetSaid>>;
	client: Client;
}): Promise<void> {
	const [{ sessions }, bindings] = await Promise.all([
		client.terminal.list.query({ workspaceId }),
		client.terminalAgents.listByWorkspace.query({ workspaceId }),
	]);
	const open = new Set(
		sessions
			.filter(({ exited }) => !exited)
			.map(({ terminalId }) => terminalId),
	);
	const { terminalId, agentSessionId } = askingAgent(
		bindings.filter(
			({ terminalId, endedAt }) =>
				endedAt === undefined && open.has(terminalId),
		),
		shown.session,
	);
	const now = (await readSaid())[workspaceId];
	if (now?.at !== shown.at || now.kind !== shown.kind) {
		throw new Error("It has moved on since this card was drawn");
	}
	// The user's answer would go in with them.
	if (useChatDraftsStore.getState().drafts[workspaceId]?.[terminalId]) {
		throw new Error("Words you haven't sent stand in its chat");
	}
	const answered = useFleetAsksStore
		.getState()
		.answering(workspaceId, terminalId);
	await client.terminal.send.mutate({
		workspaceId,
		terminalId,
		text: sanitizePromptForPty(text).trimEnd(),
		submit: true,
		onlyAgent: { sessionId: agentSessionId },
	});
	answered();
	// The user's answer puts the session first in Recent.
	useRecentSessionsStore.getState().remember(workspaceId);
}
