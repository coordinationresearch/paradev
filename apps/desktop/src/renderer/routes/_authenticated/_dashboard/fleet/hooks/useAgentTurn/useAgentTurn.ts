import { useLayoutEffect } from "react";
import { useTerminalAgentBinding } from "renderer/hooks/host-service/useTerminalAgentBindings";
import { askPlace, useFleetAsksStore } from "../../utils/fleetAsks";

/** Hides a terminal's question as soon as its agent works again, minutes before Fleet reads that screen. */
export function useAgentTurn({
	hostId,
	workspaceId,
	terminalId,
}: {
	/** Null until this window knows which Mac the workspace is on. */
	hostId: string | null;
	workspaceId: string;
	terminalId: string;
}): void {
	const agent = useTerminalAgentBinding(workspaceId, terminalId);
	const place = hostId && askPlace(hostId, workspaceId, terminalId);
	const at = agent?.endedAt === undefined ? agent?.lastEventAt : undefined;
	const isWorking = agent?.lastEventType === "Start";
	useLayoutEffect(() => {
		if (!place) return;
		const { turned } = useFleetAsksStore.getState();
		turned(place, at === undefined ? null : { isWorking, at });
		return () => turned(place, null);
	}, [place, at, isWorking]);
}
