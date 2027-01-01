import type { SessionSnapshot } from "@superset/chat/core";
import { useState } from "react";
import type { WaitingMessage } from "shared/types/waiting-messages";
import {
	type SentMessage,
	sentMessage,
	withoutId,
} from "../../../../utils/terminalChat";

type Queued = Pick<WaitingMessage, "text" | "status">;

/**
 * The message that waits for the agent's Mac, as one sent from the chat. Its
 * bubble stays the same one from when the user sent it to when the agent has it.
 */
export function useQueuedMessage(
	message: Queued | null,
	{
		handedOver,
		sent,
		snapshot,
		isWorking,
		onSent,
	}: {
		/** The last one the user sent from this chat, and the bubble it has already. */
		handedOver: { id: string; text: string } | null;
		sent: readonly SentMessage[];
		snapshot: SessionSnapshot | undefined;
		isWorking: boolean;
		/** It went out just now. */
		onSent: (message: SentMessage) => void;
	},
): SentMessage | null {
	const [seen, setSeen] = useState<(Queued & { entry: SentMessage }) | null>(
		null,
	);
	// Not in an effect: the chat would draw once without the message.
	if (message?.text !== seen?.text || message?.status !== seen?.status) {
		if (!message && seen?.status === "sending")
			onSent({ ...seen.entry, sentAt: Date.now() });
		const entryOf = ({ text }: Queued): SentMessage => {
			if (text === seen?.text) return seen.entry;
			const own = handedOver?.text === text ? handedOver.id : undefined;
			return {
				// Still in `sent` here. Counted as an earlier one, it would wait for a second copy.
				...sentMessage(own ? withoutId(sent, own) : sent, text, snapshot, {
					isWorking,
					now: Date.now(),
				}),
				id: seen?.entry.id ?? own ?? `queued-${crypto.randomUUID()}`,
			};
		};
		setSeen(
			message && {
				text: message.text,
				status: message.status,
				entry: entryOf(message),
			},
		);
	}
	return seen?.entry ?? null;
}
