import { agentStatusFromEvent } from "@superset/shared/agent-status";
import { z } from "zod";
import { sendAgentMessage } from "../terminal/terminal";
import type { TerminalAgentStore } from "../terminal-agents/store";
import type { TerminalAgentBinding } from "../terminal-agents/types";

export const sendWhileReadSchema = z.object({
	workspaceId: z.string(),
	terminalId: z.string(),
	text: z.string().min(1),
	/** The agent session the user read; null when the app didn't know it. */
	sessionId: z.string().nullable(),
	/** The event that ended the reply the user read, or "live" when the user saw the session itself. */
	read: z.union([z.number(), z.literal("live")]),
});
type Message = z.infer<typeof sendWhileReadSchema>;

type Result =
	| { sent: true }
	| {
			sent: false;
			why: "closed" | "asking" | "moved-on" | "in-doubt" | "refused";
			detail?: string;
	  };

/** Why the agent shouldn't get it, or null while it still waits on what the user read. */
export function whyNotSent(
	binding:
		| Pick<
				TerminalAgentBinding,
				"agentSessionId" | "endedAt" | "lastEventType" | "lastEventAt"
		  >
		| undefined,
	{ sessionId, read }: Pick<Message, "sessionId" | "read">,
): "closed" | "asking" | "moved-on" | null {
	if (!binding || binding.endedAt !== undefined) return "closed";
	if (sessionId && binding.agentSessionId !== sessionId) return "closed";
	if (agentStatusFromEvent(binding.lastEventType) === "permission") {
		return "asking";
	}
	return read !== "live" && binding.lastEventAt !== read ? "moved-on" : null;
}

/** The reply each terminal was last typed an answer to. */
const typedFor = new Map<string, Message["read"]>();

export function wasTypedFor({
	terminalId,
	read,
}: Pick<Message, "terminalId" | "read">): boolean {
	return typedFor.get(terminalId) === read;
}

/**
 * Fleet: types a message that waited for this Mac, if its agent still waits on
 * the reply the user read. Checked right before the text and again before Enter,
 * since a send can queue behind another one. Both times are this Mac's own.
 * `isReady` can still refuse it when its turn in that queue comes.
 */
export async function sendWhileRead(
	{ sessionId, read, ...message }: Message,
	{
		terminalAgentStore,
		...host
	}: Pick<Parameters<typeof sendAgentMessage>[0], "db" | "eventBus"> & {
		terminalAgentStore: Pick<TerminalAgentStore, "get">;
	},
	send: typeof sendAgentMessage = sendAgentMessage,
	isReady?: () => Promise<boolean>,
): Promise<Result> {
	const whyNow = () =>
		whyNotSent(terminalAgentStore.get(message.terminalId), { sessionId, read });
	const why = whyNow();
	if (why) return { sent: false, why };
	const result = await send({
		...message,
		...host,
		submit: true,
		terminalAgentStore,
		acquireDelivery: async () => {
			if (isReady && !(await isReady())) return null;
			if (!whyNow()) typedFor.set(message.terminalId, read);
			return { isValid: () => whyNow() === null };
		},
	});
	if (!("error" in result)) return { sent: true };
	// The text is in its input box, without the Enter.
	if (result.inputStaged) return { sent: false, why: "in-doubt" };
	const late = whyNow();
	return late
		? { sent: false, why: late }
		: { sent: false, why: "refused", detail: result.error };
}
