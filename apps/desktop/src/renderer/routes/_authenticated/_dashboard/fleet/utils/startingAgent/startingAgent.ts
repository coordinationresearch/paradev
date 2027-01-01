import type { TerminalAgentBinding } from "renderer/hooks/host-service/useTerminalAgentBindings";

/** The last event of an agent that was started and hasn't reported yet. */
export const NOT_REPORTED = "Launched";
/** Claude reports in 3 to 7 seconds. After this it may be asking something only the terminal shows. */
export const LONGEST_START_MS = 10_000;

/** Stands in for the agent until it reports. */
export function startingAgent({
	workspaceId,
	terminalId,
	agentId,
	startedAt,
}: {
	workspaceId: string;
	terminalId: string;
	agentId: string;
	startedAt: number;
}): TerminalAgentBinding {
	return {
		workspaceId,
		terminalId,
		agentId: agentId as TerminalAgentBinding["agentId"],
		startedAt,
		lastEventAt: startedAt,
		lastEventType: NOT_REPORTED,
	};
}

/** Whether the agent can take a message. One started with a prompt draws its box after it attaches. */
export function hasStarted(lastEventType: string, hasLaunchPrompt: boolean) {
	if (lastEventType === NOT_REPORTED) return false;
	return !(hasLaunchPrompt && lastEventType === "Attached");
}
