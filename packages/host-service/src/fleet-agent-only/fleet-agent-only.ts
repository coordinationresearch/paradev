import { agentStatusFromEvent } from "@superset/shared/agent-status";
import { TRPCError } from "@trpc/server";
import type { TerminalAgentBinding } from "../terminal-agents/types";

/**
 * Fleet: refuses an answer meant for an agent when it would land in a shell,
 * where Enter runs it, or on a permission choice, where it picks one. Checked
 * here as it's typed, since the app's own reading may be a second old.
 */
export function assertAgentTakesText(
	binding:
		| Pick<TerminalAgentBinding, "agentSessionId" | "endedAt" | "lastEventType">
		| undefined,
	/** The session that asked, when the question names it. */
	sessionId?: string,
): void {
	const isOther = sessionId && binding?.agentSessionId !== sessionId;
	if (!binding || binding.endedAt !== undefined || isOther) {
		throw new TRPCError({
			code: "PRECONDITION_FAILED",
			message: "The agent that asked is closed",
		});
	}
	if (agentStatusFromEvent(binding.lastEventType) === "permission") {
		throw new TRPCError({
			code: "PRECONDITION_FAILED",
			message: "It's waiting on a choice in the chat",
		});
	}
}
