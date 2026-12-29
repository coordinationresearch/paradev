import { toast } from "@superset/ui/sonner";
import type { FleetAction } from "main/lib/fleet-actions";
import type { MouseEvent } from "react";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { useFleetActionsStore } from "../../../../utils/fleetActions";

/** Has the launcher open one item, once at a time. For a message it shows the words first. */
export function useOpenAction(
	action: FleetAction,
	isAimed: (event: MouseEvent) => boolean,
) {
	// The launcher shows its own toast for an open that worked or failed.
	const ask = electronTrpc.window.askFleetLaunch.useMutation({
		onSuccess: (reply) => {
			if (reply === null) toast.error("The launcher didn't answer");
		},
		onError: () => toast.error("The launcher didn't answer"),
	});
	const onClick = (event: MouseEvent) => {
		if (ask.isPending || !isAimed(event)) return;
		const { hostId, workspaceId, id } = action;
		useFleetActionsStore.getState().reopenWords(action);
		ask.mutate({ op: "open-action", hostId, workspace: workspaceId, id });
	};
	return { isPending: ask.isPending, onClick };
}
