import type { NotSent, WaitingMessage } from "shared/types/waiting-messages";

const NOT_SENT: Record<NotSent, string> = {
	"moved-on": "Not sent: the session went on after the copy you read",
	unread: "Not sent: the copy you read may miss its last reply",
	asking: "Not sent: it's waiting on a choice",
	closed: "Not sent: the agent you wrote to has closed",
	"in-doubt": "May not have arrived. Check the chat before you send it again",
	refused: "Not sent",
};

/** What an empty message box says while the agent's Mac doesn't answer. */
export const waitingPlaceholder = (mac: string) =>
	`Write now, and it sends when ${mac} is back`;

/** What becomes of a message for an agent whose Mac doesn't answer, or null while there is nothing to say. */
export function waitingNote(
	message: Pick<WaitingMessage, "status" | "read" | "why" | "detail"> | null,
	{
		mac,
		isLive,
		isKept,
		isOlderMac,
	}: { mac: string; isLive: boolean; isKept: boolean; isOlderMac: boolean },
): string | null {
	if (!message) return null;
	const { status, read, why, detail } = message;
	if (status === "held" && why) {
		return [NOT_SENT[why], detail].filter(Boolean).join(": ");
	}
	if (status === "sending") return "Sending…";
	if (status === "waiting" && isLive) {
		return isOlderMac ? `Sends once ${mac} updates Paradev` : "About to send";
	}
	if (!isKept) return "This Mac couldn't save it, so quitting loses it";
	if (status !== "waiting") return null;
	return read === null
		? `Won't send by itself: this copy may miss its last reply. Send it when ${mac} is back`
		: `Sends when ${mac} is back`;
}
