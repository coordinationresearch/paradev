import { useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";
import { navigateToWorkspace } from "renderer/routes/_authenticated/_dashboard/utils/workspace-navigation";
import { useChatSubagentStore } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/hooks/usePaneRegistry/stores/chatSubagentStore";
import { agentRowPlace } from "../../utils/agentRowPlace";
import type { AgentTreeRow } from "../../utils/agentTree";

/** Goes to an agent's own workspace, with its terminal or chat in focus. */
export function useGoToAgent(): (row: AgentTreeRow) => void {
	const navigate = useNavigate();
	return useCallback(
		(row) => {
			const { terminalId, chatSessionId, subagentId } = row;
			if (terminalId && chatSessionId && subagentId) {
				useChatSubagentStore.getState().open(terminalId, subagentId);
			}
			void navigateToWorkspace(row.workspaceId, navigate, {
				search: {
					...(chatSessionId ? { sessionId: chatSessionId } : { terminalId }),
					focusRequestId: crypto.randomUUID(),
				},
			});
		},
		[navigate],
	);
}

export function useOpenAgentRow({
	onOpenLink,
	onOpenPane,
}: {
	onOpenLink: (url: string) => void;
	onOpenPane: (key: string) => void;
}): (row: AgentTreeRow) => void {
	const goTo = useGoToAgent();
	return (row) => {
		const place = agentRowPlace(row);
		if (place === "pane") onOpenPane(row.key);
		else if (place === "workspace") goTo(row);
		else if (row.link) onOpenLink(row.link);
	};
}
