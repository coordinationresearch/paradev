import { useLingui } from "@lingui/react/macro";
import type {
	AgentChange,
	Unchanged,
} from "@superset/shared/fleet-agent-terminal";
import { toast } from "@superset/ui/sonner";
import { useState } from "react";
import { useWorkspaceHostUrl } from "renderer/hooks/host-service/useWorkspaceHostUrl";
import { getHostServiceClientByUrl } from "renderer/lib/host-service-client";
import { terminalRuntimeRegistry } from "renderer/lib/terminal/terminal-runtime-registry";
import { changeSession } from "../../utils/changeSession";
import { useChatDraftsStore } from "../../utils/chatDrafts";
import {
	modelPicks,
	permissionPicks,
	useShownSettings,
} from "../useShownSettings";

/** What a terminal's agent runs with, and a way to change it for that session. */
export function useAgentSettings({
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
	const [changing, setChanging] = useState<AgentChange | null>(null);
	const target = { workspaceId, terminalId };

	const { data, refetch } = useShownSettings({
		hostUrl,
		...target,
		agentId: agent.agentId,
		isLive: true,
		isPaused: changing !== null,
	});

	const reasons: Record<Unchanged, string> = {
		asking: t({ message: "The agent is asking something. Answer it first." }),
		menu: t({ message: "A menu is open in the terminal. Close it first." }),
		draft: t({ message: "The terminal has words you typed and didn't send." }),
		"in-doubt": t({
			message: "Your message may be in the terminal's box, not sent.",
		}),
		closed: t({ message: "The agent has stopped." }),
		missing: t({ message: "This session doesn't offer it." }),
		failed: t({ message: "The terminal didn't take it." }),
	};

	/** `model` is the id a model change picked, which the agent's file has only after its next reply. */
	const change = async (wanted: AgentChange, model?: string) => {
		if (!hostUrl || changing) return;
		setChanging(wanted);
		const client = getHostServiceClientByUrl(hostUrl);
		const release = terminalRuntimeRegistry.holdKeys(
			terminalId,
			terminalInstanceId,
		);
		let unchanged: Unchanged | null = "failed";
		try {
			unchanged = await changeSession(client, {
				...target,
				agent,
				typed:
					useChatDraftsStore.getState().drafts[workspaceId]?.[terminalId] ?? "",
				said,
				isLeft,
				change: wanted,
			});
			const at = Date.now();
			if (unchanged === null && wanted.kind === "permission") {
				permissionPicks.set(terminalId, { permission: wanted.id, at });
			} else if (unchanged === null && wanted.kind === "model" && model) {
				modelPicks.set(terminalId, { model, effort: wanted.effort, at });
			}
		} catch (error) {
			console.error("[fleet] changing the agent failed", error);
		} finally {
			release(unchanged === null);
		}
		const notice = `not-changed-${terminalId}`;
		if (!unchanged) toast.dismiss(notice);
		else {
			toast.error(t({ message: "Not changed" }), {
				id: notice,
				description: reasons[unchanged],
				action: {
					label: t({ message: "Open Terminal" }),
					onClick: onShowTerminal,
				},
			});
		}
		await refetch();
		setChanging(null);
	};

	return { settings: data ?? null, changing, change };
}
