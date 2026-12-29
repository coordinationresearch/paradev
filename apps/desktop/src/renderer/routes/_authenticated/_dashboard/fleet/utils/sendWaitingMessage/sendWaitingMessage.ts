import { TRPCClientError } from "@trpc/client";
import type { HostServiceClient } from "renderer/lib/host-service-client";
import type {
	SendOutcome,
	WaitingMessage,
} from "shared/types/waiting-messages";
import { useRecentSessionsStore } from "../recentSessions";
import { useWaitingMessagesStore } from "../waitingMessages";

/** The part of a Mac's client a message needs. */
interface Client {
	terminal: Pick<
		HostServiceClient["terminal"],
		"takesWaitingMessages" | "sendWhileRead"
	>;
}

/** A request on a dead link never settles by itself. Main gives up later still. */
const GIVE_UP_MS = 30_000;

const lacksTheCall = (error: unknown) =>
	error instanceof TRPCClientError && error.data?.code === "NOT_FOUND";

async function deliver(
	{ workspaceId, terminalId, text, sessionId, read }: WaitingMessage,
	client: Client,
): Promise<SendOutcome> {
	if (read === null) return { status: "held", why: "unread" };
	try {
		const result = await client.terminal.sendWhileRead.mutate(
			{ workspaceId, terminalId, text: text.trimEnd(), sessionId, read },
			{ signal: AbortSignal.timeout(GIVE_UP_MS) },
		);
		return result.sent
			? { status: "sent" }
			: { status: "held", why: result.why, detail: result.detail };
	} catch (error) {
		// It went back to an older version since it was asked.
		return lacksTheCall(error)
			? { status: "waiting" }
			: { status: "held", why: "in-doubt" };
	}
}

/**
 * Sends a waiting message now that its Mac seems to answer. Main gives it to
 * one window, and the Mac types it only while the agent still waits on what the user
 * read. While the Mac doesn't answer the first question, or is on a version
 * without the call, it keeps waiting.
 */
export async function sendWaitingMessage(
	{
		terminalId,
		workspaceId,
		hostId,
	}: Pick<WaitingMessage, "terminalId" | "workspaceId" | "hostId">,
	client: Client,
	{ claim, settle, setOlderMac } = useWaitingMessagesStore.getState(),
): Promise<void> {
	try {
		await client.terminal.takesWaitingMessages.query(undefined, {
			signal: AbortSignal.timeout(GIVE_UP_MS),
		});
	} catch (error) {
		if (lacksTheCall(error)) setOlderMac(hostId, true);
		return;
	}
	setOlderMac(hostId, false);
	const message = await claim(terminalId);
	if (!message) return;
	const outcome = await deliver(message, client);
	await settle(terminalId, message.rev, outcome);
	// The user's message puts the session first in Recent.
	if (outcome.status === "sent") {
		useRecentSessionsStore.getState().remember(workspaceId);
	}
}
