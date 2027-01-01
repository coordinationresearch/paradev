import { useHostWorkspacesSelector } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { askPlace, useFleetAsksStore } from "../../utils/fleetAsks";
import { queueStage } from "../../utils/queue";
import { useWaitingMessagesStore } from "../../utils/waitingMessages";

/**
 * Whether the session the user reads is finished, so archiving it is the likely next
 * step: in Review or Done, with nothing of the user's on its way to it. The phone's
 * Archive has the same rule.
 */
export function useCanArchive({
	hostId,
	workspaceId,
	terminalId,
}: {
	hostId: string | null;
	workspaceId: string;
	terminalId: string;
}): boolean {
	const isFinished = useHostWorkspacesSelector((list) => {
		const workspace = list.findWorkspace(workspaceId);
		if (!workspace || workspace.archivedAt != null) return false;
		const stage = queueStage(workspace);
		return stage === "review" || stage === "done";
	});
	const isAnswering = useFleetAsksStore(
		({ sending }) =>
			hostId !== null && sending.has(askPlace(hostId, workspaceId, terminalId)),
	);
	const hasMessage = useWaitingMessagesStore(
		({ messages }) => messages[terminalId] !== undefined,
	);
	return isFinished && !isAnswering && !hasMessage;
}
