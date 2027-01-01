import { agentStatusFromEvent } from "@superset/shared/agent-status";
import { useEffect } from "react";
import { useTerminalAgentBindings } from "renderer/hooks/host-service/useTerminalAgentBindings";
import type { HostWorkspaceItem } from "renderer/hooks/host-workspaces/useHostWorkspaces";
import { electronTrpc } from "renderer/lib/electron-trpc";
import type { FleetSaid } from "shared/types/fleet-said";
import type { QueueItem } from "../../utils/queue";
import { type SessionCard, sessionCard } from "../../utils/sessionCard";
import { useFleetSaid } from "../useFleetSaid";

const REREAD_MS = 10_000;

/** What a session on the grid wants from the user, kept as new as its name. */
export function useGridCard(
	item: QueueItem,
	workspace: HostWorkspaceItem,
): { card: SessionCard; said: FleetSaid | null } {
	const { hostId, name } = workspace;
	const said = useFleetSaid(workspace, REREAD_MS);
	const utils = electronTrpc.useUtils();
	// The name carries the stage, which changes with each reply.
	// biome-ignore lint/correctness/useExhaustiveDependencies: a new name is news.
	useEffect(() => {
		void utils.window.getFleetSaid.invalidate({ hostId });
	}, [hostId, name, utils]);

	const bindings = useTerminalAgentBindings(item.id);
	const isChoosing = [...bindings.values()].some(
		({ endedAt, lastEventType }) =>
			endedAt == null && agentStatusFromEvent(lastEventType) === "permission",
	);
	const card = sessionCard({
		name,
		rowStage: item.stage,
		said,
		isReachable: item.reachable,
		isChoosing,
	});
	return { card, said };
}
