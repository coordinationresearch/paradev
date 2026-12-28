import type { HostServiceClient } from "renderer/lib/host-service-client";
import { agentBox, claudeBox, sameWords } from "../agentBox";

interface Client {
	terminal: Pick<HostServiceClient["terminal"], "sendWhileRead" | "snapshot">;
}

/** Why a message from the chat stayed in it. */
export type Unsent =
	| "asking"
	| "closed"
	| "draft"
	| "failed"
	| "in-doubt"
	| "menu";

const REASONS: Readonly<Record<string, Unsent>> = {
	asking: "asking",
	closed: "closed",
	"in-doubt": "in-doubt",
};

/**
 * Types a message from the chat into the terminal's agent, which may be busy:
 * it queues the message then. Null means it went.
 */
export async function sendFromChat({
	client,
	workspaceId,
	terminalId,
	agent,
	text,
	typed,
	said,
	isLeft,
}: {
	client: Client;
	workspaceId: string;
	terminalId: string;
	agent: { agentId: "claude" | "codex"; agentSessionId?: string };
	text: string;
	/** What the user typed in the terminal itself and hasn't sent. */
	typed: string;
	/** What the user sent last. Claude, stopped early, has it in its box again. */
	said: readonly string[];
	/** Stopping Claude left some of the user's words in its box. */
	isLeft: boolean;
}): Promise<Unsent | null> {
	const screen = await client.terminal.snapshot.query({
		workspaceId,
		terminalId,
	});
	const rows = screen.text.split("\n");
	const box = agentBox(agent.agentId, rows);
	if (!box) return "menu";
	// The box alone can't say: a suggestion from the agent looks the same there.
	if (box.text && typed.trim()) return "draft";
	const claude = agent.agentId === "claude" ? claudeBox(rows) : null;
	if (claude?.text && !claude.isQueue) {
		if (claude.isPaste) return "draft";
		if (said.some((message) => sameWords(message, claude.text))) return "draft";
		if (isLeft) return "in-doubt";
	}
	const result = await client.terminal.sendWhileRead.mutate({
		workspaceId,
		terminalId,
		text,
		sessionId: agent.agentSessionId ?? null,
		read: "live",
	});
	return result.sent ? null : (REASONS[result.why] ?? "failed");
}

/** Whether what the user sent opened a menu, which only the terminal can show. */
export async function opensMenu({
	client,
	workspaceId,
	terminalId,
	agentId,
}: {
	client: Client;
	workspaceId: string;
	terminalId: string;
	agentId: "claude" | "codex";
}): Promise<boolean> {
	const screen = await client.terminal.snapshot
		.query({ workspaceId, terminalId })
		.catch(() => null);
	return screen !== null && !agentBox(agentId, screen.text.split("\n"));
}
