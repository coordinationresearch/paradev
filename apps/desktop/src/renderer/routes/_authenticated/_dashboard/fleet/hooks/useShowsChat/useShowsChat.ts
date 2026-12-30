import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useWorkspaceHostUrl } from "renderer/hooks/host-service/useWorkspaceHostUrl";
import { useHeldFor } from "../../components/FleetLivePane/heldPane";
import { keptChats } from "../../utils/keptChats";
import { paneReads } from "../../utils/paneReads";

/**
 * Whether a pane shows its agent's chat. A pane held for a moment shows the
 * chat this window already has, and reads it meanwhile when it has none.
 */
export function useShowsChat({
	isChosen,
	workspaceId,
	terminalId,
	agent,
}: {
	isChosen: boolean;
	workspaceId: string;
	terminalId: string;
	agent: object | null;
}): boolean {
	const held = useHeldFor();
	const wantsChat = isChosen && agent !== null;
	const hostUrl = useWorkspaceHostUrl(workspaceId);
	const watch = useCallback(
		(watcher: () => void) => keptChats.watch(terminalId, watcher),
		[terminalId],
	);
	const isKept = useSyncExternalStore(watch, () =>
		Boolean(keptChats.get(terminalId)),
	);
	const readsNow = wantsChat && held === "brief" && !isKept;
	useEffect(() => {
		if (!readsNow || !hostUrl) return;
		void paneReads({ hostUrl, workspaceId, terminalId })("newer").catch(
			() => {},
		);
	}, [readsNow, hostUrl, workspaceId, terminalId]);
	return wantsChat && (held === null || (held === "brief" && isKept));
}
