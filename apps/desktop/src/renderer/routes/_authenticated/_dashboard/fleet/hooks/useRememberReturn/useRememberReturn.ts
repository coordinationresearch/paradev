import { useEffect } from "react";
import { terminalRuntimeRegistry } from "renderer/lib/terminal/terminal-runtime-registry";
import { useRecentSessionsStore } from "../../utils/recentSessions";

/** Return in this pane's terminal puts its session first in Recent. */
export function useRememberReturn(
	workspaceId: string,
	terminalId: string,
	instanceId: string,
): void {
	useEffect(
		() =>
			terminalRuntimeRegistry.onReturn(
				terminalId,
				() => useRecentSessionsStore.getState().remember(workspaceId),
				instanceId,
			),
		[workspaceId, terminalId, instanceId],
	);
}
