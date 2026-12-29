import { useFleetAsksStore } from "../fleetAsks";
import { useWaitingMessagesStore } from "../waitingMessages";

/**
 * A waiting message that was sent answers the question listed there, so Take
 * stops offering it. The Mac types a message only while its agent still waits
 * on what the user read, so a question listed meanwhile is that one. Each window
 * follows main's messages for this, since only one of them sends. Runs until
 * the function it returns is called.
 */
export function followAnsweredByMessage(): () => void {
	return useWaitingMessagesStore.subscribe(({ messages }, before) => {
		for (const message of Object.values(before.messages)) {
			const { terminalId, workspaceId, status } = message;
			// One that wasn't sent stays, as held or waiting.
			if (status !== "sending" || messages[terminalId]) continue;
			useFleetAsksStore.getState().answering(workspaceId, terminalId)();
		}
	});
}
