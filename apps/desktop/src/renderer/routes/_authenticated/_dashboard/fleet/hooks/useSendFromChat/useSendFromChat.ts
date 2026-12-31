import { useLingui } from "@lingui/react/macro";
import { sanitizePromptForPty } from "@superset/shared/agent-prompt-launch";
import {
	opensMenu,
	sendFromChat,
	type Unsent,
} from "@superset/shared/fleet-agent-terminal";
import { toast } from "@superset/ui/sonner";
import { useWorkspaceHostUrl } from "renderer/hooks/host-service/useWorkspaceHostUrl";
import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { terminalRuntimeRegistry } from "renderer/lib/terminal/terminal-runtime-registry";
import { useChatDraftsStore } from "../../utils/chatDrafts";
import { useFleetAsksStore } from "../../utils/fleetAsks";
import { noteUnsent } from "../../utils/noteUnsent";
import { useRecentSessionsStore } from "../../utils/recentSessions";

/** How long an agent takes to draw the menu a command opens. */
const MENU_MS = 700;

/** Sends to the terminal's agent and gives the words it took, or says why not and throws, which keeps the user's words. */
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
	const reasons: Record<Unsent, string> = {
		asking: t({ message: "The agent is asking something. Answer it first." }),
		menu: t({ message: "A menu is open in the terminal. Close it first." }),
		draft: t({
			message: "The terminal has words you typed and didn't send.",
		}),
		"in-doubt": t({
			message: "Your message may be in the terminal's box, not sent.",
		}),
		closed: t({ message: "The agent has stopped." }),
		failed: t({ message: "The terminal didn't take it." }),
	};

	return async (message: string) => {
		const text = sanitizePromptForPty(message).trimEnd();
		const answered = useFleetAsksStore
			.getState()
			.answering(workspaceId, terminalId);
		const typed =
			useChatDraftsStore.getState().drafts[workspaceId]?.[terminalId] ?? "";
		const target = { workspaceId, terminalId };
		const client = hostUrl ? getHostServiceClientByUrl(hostUrl) : null;
		const release = terminalRuntimeRegistry.holdKeys(
			terminalId,
			terminalInstanceId,
		);
		const startedAt = performance.now();
		let problem: unknown;
		let unsent: Unsent | null = "failed";
		try {
			if (client) {
				unsent = await sendFromChat({
					...target,
					client,
					agent,
					text,
					typed,
					said,
					isLeft,
				});
			}
		} catch (error) {
			problem = error;
			console.error("[fleet] sending from the chat view failed", error);
		} finally {
			release(unsent === null);
		}
		if (unsent) {
			noteUnsent(unsent, startedAt, problem);
			toast.error(t({ message: "Not sent" }), {
				description: reasons[unsent],
				action: {
					label: t({ message: "Open Terminal" }),
					onClick: onShowTerminal,
				},
			});
			throw new Error(`not sent: ${unsent}`);
		}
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
