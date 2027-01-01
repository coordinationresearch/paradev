import {
	inTheBox,
	sendFromChat,
	type Unsent,
} from "@superset/shared/fleet-agent-terminal";
import type { HostServiceClient } from "renderer/lib/host-service-client";
import { isHostServiceConnectionError } from "renderer/lib/utils/isHostServiceConnectionError";
import type { MessageQueue } from "../../components/FleetLivePane/messageQueue";

/** Together less than main holds a turn. */
const LIMITS = { look: 10_000, send: 30_000 };

interface Client {
	terminal: Pick<HostServiceClient["terminal"], "snapshot" | "sendWhileRead">;
}

/** "away": its Mac didn't answer. "behind": another message comes first. */
export type NotSent = Unsent | "away" | "behind";

export type SendResult =
	| { status: "sent" }
	/** It goes by itself when the agent's Mac is back. */
	| { status: "waits"; problem?: unknown }
	| { status: "unsent"; why: NotSent; problem?: unknown };

class NoAnswer extends Error {}

/** The signal alone isn't enough: a call that shares a request can't be aborted. */
function within<T>(
	ms: number,
	call: (options: { signal: AbortSignal }) => Promise<T>,
): Promise<T> {
	const signal = AbortSignal.timeout(ms);
	return Promise.race([
		call({ signal }),
		new Promise<never>((_, reject) => {
			signal.addEventListener("abort", () => reject(new NoAnswer("no answer")));
		}),
	]);
}

/**
 * Sends a message from the chat, or leaves it in the queue while its Mac is
 * away. It never goes ahead of one that is in the queue already.
 */
export async function sendOrWait({
	client,
	queue,
	rows,
	limits = LIMITS,
	...message
}: Omit<Parameters<typeof sendFromChat>[0], "client" | "onHandOver"> & {
	client: Client | null;
	queue: MessageQueue | null;
	/** The agent's screen as this Mac last had it. */
	rows: () => readonly string[] | null;
	limits?: typeof LIMITS;
}): Promise<SendResult> {
	const wait = async (problem?: unknown): Promise<SendResult> => {
		const unsent = (why: NotSent) =>
			({ status: "unsent", why, problem }) as const;
		const screen = rows();
		if (!queue || !screen) return unsent("away");
		const { agentId, agentSessionId } = message.agent;
		const inTheWay = inTheBox({ ...message, agentId, rows: screen });
		if (inTheWay) return unsent(inTheWay);
		const added = await queue.add(message.text, agentSessionId);
		if (added === "queued") return { status: "waits", problem };
		return unsent(added === "behind" ? "behind" : "away");
	};
	const send = async (terminal: Client["terminal"]): Promise<SendResult> => {
		const startedAt = Date.now();
		let isHandedOver = false;
		try {
			const why = await sendFromChat({
				...message,
				client: {
					terminal: {
						snapshot: {
							query: (input) =>
								within(limits.look, (options) =>
									terminal.snapshot.query(input, options),
								),
						},
						sendWhileRead: {
							mutate: (input) =>
								within(limits.send, (options) =>
									terminal.sendWhileRead.mutate(input, options),
								),
						},
					},
				},
				onHandOver: () => {
					// This Mac slept since, so its turn may be over.
					if (Date.now() - startedAt > limits.look) throw new NoAnswer("late");
					isHandedOver = true;
				},
			});
			return why ? { status: "unsent", why } : { status: "sent" };
		} catch (problem) {
			const isCutOff =
				problem instanceof NoAnswer || isHostServiceConnectionError(problem);
			if (!isCutOff) return { status: "unsent", why: "failed", problem };
			// The terminal may have it, so it must not go again by itself.
			if (isHandedOver) return { status: "unsent", why: "in-doubt", problem };
			return wait(problem);
		}
	};

	if (queue?.isOpen) {
		const waited = await wait();
		if (waited.status === "waits") return waited;
	}
	if (!client) return { status: "unsent", why: "failed" };
	if (!queue) return send(client.terminal);
	let endTurn: (() => void) | null;
	try {
		endTurn = await queue.takeTurn();
	} catch (problem) {
		return { status: "unsent", why: "failed", problem };
	}
	if (!endTurn) return { status: "unsent", why: "behind" };
	try {
		return await send(client.terminal);
	} finally {
		endTurn();
	}
}
