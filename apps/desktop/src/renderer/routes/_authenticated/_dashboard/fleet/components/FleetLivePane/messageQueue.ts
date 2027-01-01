import { createContext, useContext } from "react";

/** Where a pane's messages wait for a Mac that doesn't answer. */
export interface MessageQueue {
	/** Its Mac is away, and the next message can wait for it. */
	isOpen: boolean;
	hostName: string | null;
	/** `sessionId` is the one the user wrote to. "behind" another message, or "refused". */
	add: (
		text: string,
		sessionId: string | undefined,
	) => Promise<"queued" | "behind" | "refused">;
	/** Holds the queue back while the chat sends. Null while a message is in front. */
	takeTurn: () => Promise<(() => void) | null>;
}

const Queue = createContext<MessageQueue | null>(null);

export const MessageQueueProvider = Queue.Provider;

export const useMessageQueue = (): MessageQueue | null => useContext(Queue);
