import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import {
	TERMINAL_AGENT_BINDINGS_QUERY_KEY_PREFIX,
	type TerminalAgentBinding,
} from "renderer/hooks/host-service/useTerminalAgentBindings/useTerminalAgentBindings";
import { savedCopies } from "renderer/lib/terminal/saved-copies-files";

/**
 * Notes each agent's last event as its Mac lists it, so a saved copy can tell
 * whether it shows the agent's last reply. The sidebar already asks again on
 * every event.
 */
export function useAgentReads(): void {
	const queryClient = useQueryClient();
	useEffect(() => {
		const cache = queryClient.getQueryCache();
		const note = (query: ReturnType<typeof cache.getAll>[number]) => {
			const [prefix, workspaceId] = query.queryKey;
			if (prefix !== TERMINAL_AGENT_BINDINGS_QUERY_KEY_PREFIX[0]) return;
			const { data, dataUpdatedAt } = query.state;
			if (typeof workspaceId !== "string" || !Array.isArray(data)) return;
			savedCopies.setAgents(
				workspaceId,
				data as TerminalAgentBinding[],
				dataUpdatedAt,
			);
		};
		cache.getAll().forEach(note);
		return cache.subscribe((event) => {
			if (event.type !== "updated" || event.action.type !== "success") return;
			// Not what the app itself guessed before its Mac answered.
			if (!event.action.manual) note(event.query);
		});
	}, [queryClient]);
}
