import { useTerminalAgentBindings } from "renderer/hooks/host-service/useTerminalAgentBindings";
import { isDrafting, useChatDraftsStore } from "../../utils/chatDrafts";

/** Whether words the user hasn't sent stand in the prompt of an agent open in this session. */
export function useIsDrafting(workspaceId: string | null): boolean {
	const agents = useTerminalAgentBindings(workspaceId ?? "");
	const drafts = useChatDraftsStore((state) =>
		workspaceId === null ? undefined : state.drafts[workspaceId],
	);
	return isDrafting(drafts, agents);
}
