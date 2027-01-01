import { useLingui } from "@lingui/react/macro";
import { sanitizePromptForPty } from "@superset/shared/agent-prompt-launch";
import { opensMenu } from "@superset/shared/fleet-agent-terminal";
import { toast } from "@superset/ui/sonner";
import { useWorkspaceHostUrl } from "renderer/hooks/host-service/useWorkspaceHostUrl";
import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { terminalRuntimeRegistry } from "renderer/lib/terminal/terminal-runtime-registry";
import { useMessageQueue } from "../../components/FleetLivePane/messageQueue";
import { useChatDraftsStore } from "../../utils/chatDrafts";
import { useFleetAsksStore } from "../../utils/fleetAsks";
import { lastRows } from "../../utils/lastRows";
import { moveWords } from "../../utils/moveWords";
import { noteUnsent } from "../../utils/noteUnsent";
import { useRecentSessionsStore } from "../../utils/recentSessions";
import {
	type NotSent,
	type SendResult,
	sendOrWait,
} from "../../utils/sendOrWait";

/** How long an agent takes to draw the menu a command opens. */
const MENU_MS = 700;

/** One notice for each terminal, however often the user tries. */
export const notSentNotice = (terminalId: string) => `not-sent-${terminalId}`;

/**
 * Sends to the terminal's agent and gives the words it took, or null when they
 * wait for its Mac. Otherwise it says why not and throws, which keeps the user's words.
 */
export function useSendFromChat({
	workspaceId,
	terminalId,
	terminalInstanceId,
	agent,
	said,
	isLeft,
	onShowTerminal,
}: {
	workspaceId: string;
	terminalId: string;
	terminalInstanceId: string;
	agent: { agentId: "claude" | "codex"; agentSessionId?: string };
	said: readonly string[];
	isLeft: boolean;
	onShowTerminal: () => void;
}) {
	const { t } = useLingui();
	const hostUrl = useWorkspaceHostUrl(workspaceId);
	const queue = useMessageQueue();
	const reasons: Record<Exclude<NotSent, "menu">, string> = {
		asking: t({ message: "The agent is asking something. Answer it first." }),
		draft: t({
			message: "The terminal has words you typed and didn't send.",
		}),
		"in-doubt": t({
			message: "Your message may be in the terminal's box, not sent.",
		}),
		closed: t({ message: "The agent has stopped." }),
		away: t({ message: "The Mac it runs on isn't answering." }),
		behind: t({ message: "Another message for this agent comes first." }),
		failed: t({ message: "The terminal didn't take it." }),
	};

	return async (message: string) => {
		const text = sanitizePromptForPty(message).trimEnd();
		const answered = useFleetAsksStore
			.getState()
			.answering(workspaceId, terminalId);
		const target = { workspaceId, terminalId };
		const client = hostUrl ? getHostServiceClientByUrl(hostUrl) : null;
		const startedAt = performance.now();
		const notice = notSentNotice(terminalId);
		if (!queue?.isOpen) {
			await moveWords({
				...target,
				hostUrl,
				terminalInstanceId,
				agentId: agent.agentId,
				isOpening: false,
			});
		}
		const typed =
			useChatDraftsStore.getState().drafts[workspaceId]?.[terminalId] ?? "";
		const release = terminalRuntimeRegistry.holdKeys(
			terminalId,
			terminalInstanceId,
		);
		let isSent = false;
		let result: SendResult;
		try {
			result = await sendOrWait({
				...target,
				client,
				queue,
				rows: () => {
					const terminal = terminalRuntimeRegistry.getTerminal(
						terminalId,
						terminalInstanceId,
					);
					return terminal && lastRows(terminal);
				},
				agent,
				text,
				typed,
				said,
				isLeft,
			});
			isSent = result.status === "sent";
		} finally {
			release(isSent);
		}
		if (result.status !== "sent" && result.problem) {
			console.error("[fleet] sending from the chat failed", result.problem);
		}
		if (result.status === "waits") {
			noteUnsent("queued", startedAt, result.problem);
			toast.dismiss(notice);
			return null;
		}
		if (result.status === "unsent") {
			const { why, problem } = result;
			noteUnsent(why, startedAt, problem);
			if (why === "menu") {
				toast.dismiss(notice);
				onShowTerminal();
				throw new Error(`not sent: ${why}`);
			}
			toast.error(t({ message: "Not sent" }), {
				id: notice,
				description: reasons[why],
				action: {
					label: t({ message: "Open Terminal" }),
					onClick: onShowTerminal,
				},
			});
			throw new Error(`not sent: ${why}`);
		}
		toast.dismiss(notice);
		useRecentSessionsStore.getState().remember(workspaceId);
		answered();
		if (!client || !text.startsWith("/")) return text;
		setTimeout(() => {
			const { agentId } = agent;
			void opensMenu({ ...target, client, agentId }).then((isMenu) => {
				if (isMenu) onShowTerminal();
			});
		}, MENU_MS);
		return text;
	};
}
