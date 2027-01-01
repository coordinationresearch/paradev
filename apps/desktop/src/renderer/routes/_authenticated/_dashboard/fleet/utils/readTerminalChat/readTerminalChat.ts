import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { type TerminalChat, withPage } from "../terminalChat";
import { withinMs } from "../withinMs";

/** A lost link can leave a read unanswered, and the next one waits for it. */
const READ_MS = 20_000;

export interface ChatPlace {
	hostUrl: string;
	workspaceId: string;
	terminalId: string;
}

/** One more page of a terminal's chat, after the ones in `before`. Null while its agent has written none. */
export async function readTerminalChat(
	{ hostUrl, workspaceId, terminalId }: ChatPlace,
	before: TerminalChat | null,
	kind: "newer" | "older",
	/** The host says when the agent writes more, if it can. */
	watch = false,
): Promise<TerminalChat | null> {
	const request = !before
		? ({ kind: "latest" } as const)
		: kind === "older"
			? ({
					kind,
					file: before.file,
					before: before.start,
					loose: before.loose,
				} as const)
			: ({
					kind,
					file: before.file,
					start: before.start,
					turn: before.turn,
					end: before.end,
					loose: before.loose,
				} as const);
	const { sessionChat } = getHostServiceClientByUrl(hostUrl).terminalAgents;
	const answer = await withinMs(READ_MS, (signal) =>
		sessionChat.query({ workspaceId, terminalId, request, watch }, { signal }),
	);
	return answer ? withPage(before, answer) : null;
}
