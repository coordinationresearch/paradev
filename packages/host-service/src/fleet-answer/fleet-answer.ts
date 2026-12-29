import { waitingBoxRow } from "@superset/shared/fleet-answer-box";
import { z } from "zod";
import {
	sendWhileRead,
	sendWhileReadSchema,
	wasTypedFor,
} from "../fleet-waiting-message";
import { snapshotSession } from "../terminal/terminal";

export const answerWhileReadSchema = sendWhileReadSchema.extend({
	sessionId: z.string(),
	/** The event that ended the turn that asked. */
	read: z.number(),
});
type Answer = z.infer<typeof answerWhileReadSchema>;

type Result =
	| Awaited<ReturnType<typeof sendWhileRead>>
	| { sent: false; why: "answered" | "not-empty" };

/**
 * Fleet: types the user's answer if the agent still waits on the turn that asked and
 * its screen ends in an empty input box. One answer goes to a turn, since a
 * second window may show the same question.
 */
export async function answerWhileRead(
	answer: Answer,
	host: Parameters<typeof sendWhileRead>[1],
	{
		snapshot,
		send,
	}: {
		snapshot: typeof snapshotSession;
		send?: Parameters<typeof sendWhileRead>[2];
	} = { snapshot: snapshotSession },
): Promise<Result> {
	const { workspaceId, terminalId } = answer;
	const { db, eventBus } = host;
	let isEmpty = true;
	// Asked when nothing else can type: a send ahead of this one may take a while.
	const isReady = async () => {
		if (wasTypedFor(answer)) return false;
		const screen = await snapshot({
			workspaceId,
			terminalId,
			db,
			eventBus,
		}).catch(() => null);
		isEmpty =
			screen !== null &&
			"text" in screen &&
			waitingBoxRow(screen.text.split("\n")) !== null;
		return isEmpty;
	};
	// A second answer waits here too: the first one's Return comes after its text.
	const result = await sendWhileRead(answer, host, send, isReady);
	if (result.sent || result.why === "in-doubt") return result;
	// This one typed nothing, so another one did.
	if (wasTypedFor(answer)) return { sent: false, why: "answered" };
	return isEmpty ? result : { sent: false, why: "not-empty" };
}
