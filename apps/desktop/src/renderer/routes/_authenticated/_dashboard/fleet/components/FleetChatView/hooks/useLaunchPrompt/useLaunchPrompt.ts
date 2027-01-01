import { workspaceTrpc } from "@superset/workspace-client";

/** What the agent here was started with, while its file has no message of the user's. A Mac on an older ParaFleet can't say. */
export function useLaunchPrompt({
	workspaceId,
	terminalId,
	isWaiting,
	known,
}: {
	workspaceId: string;
	terminalId: string;
	isWaiting: boolean;
	/** The pane has it already, for an agent that hasn't reported. */
	known: string | null;
}): { launchPrompt: string | null; isAskingHost: boolean } {
	const { data, isLoading } =
		workspaceTrpc.terminalAgents.launchPrompt.useQuery(
			{ workspaceId, terminalId },
			{
				enabled: isWaiting && known === null,
				retry: false,
				// The host forgets it once it's answered, so a later look asks again.
				gcTime: 0,
			},
		);
	return {
		launchPrompt: (isWaiting && (known ?? data)) || null,
		isAskingHost: isWaiting && known === null && isLoading,
	};
}
