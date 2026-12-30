import { toast } from "@superset/ui/sonner";
import type { FleetAction } from "main/lib/fleet-actions";
import type { MouseEvent } from "react";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { useFleetActionsStore } from "../../../../utils/fleetActions";
import { wordsItem } from "../../../../utils/fleetWords";

/** Has the launcher open one item, once at a time from anywhere. For a message it shows the words first. */
export function useOpenAction(
	action: FleetAction | null,
	isAimed: (event: MouseEvent) => boolean,
	/** From a message's card, which has the words already, so the app opens at once. */
	{ isInPeer = false } = {},
) {
	// The launcher shows its own toast for an open that worked or failed.
	const ask = electronTrpc.window.askFleetLaunch.useMutation({
		onSuccess: (reply) => {
			if (reply === null) toast.error("The launcher didn't answer");
		},
		onError: () => toast.error("The launcher didn't answer"),
	});
	const isPending = useFleetActionsStore(
		({ opening }) => action !== null && opening.has(wordsItem(action)),
	);
	/** Whether the launcher says that it opened. */
	const open = async (): Promise<boolean> => {
		const { startOpen, endOpen, reopenWords } = useFleetActionsStore.getState();
		if (!action || !startOpen(action)) return false;
		const { hostId, workspaceId, id } = action;
		if (!isInPeer) reopenWords(action);
		const reply = await ask
			.mutateAsync({
				...{ op: "open-action", hostId, workspace: workspaceId, id },
				...(isInPeer && { inApp: true }),
			})
			.catch(() => null);
		endOpen(action);
		return reply?.op === "open-action" && reply.opened;
	};
	const onClick = (event: MouseEvent) => {
		if (isAimed(event)) void open();
	};
	return { isPending, open, onClick };
}
