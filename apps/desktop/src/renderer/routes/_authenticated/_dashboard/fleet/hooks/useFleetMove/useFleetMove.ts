import { toast } from "@superset/ui/sonner";
import { useCallback } from "react";
import { electronTrpcClient } from "renderer/lib/trpc-client";

export interface FleetMove {
	workspaceId: string;
	/** The Mac the session is on. */
	hostId: string;
	/** A Mac's key in Fleet's list, or an agent. */
	to: string;
	/** What the user calls it. */
	name: string;
}

/** Moves a session to another Mac or agent. The toast stays up until it has. */
export function useFleetMove() {
	return useCallback(({ name, ...move }: FleetMove) => {
		toast.promise(electronTrpcClient.window.moveFleetSession.mutate(move), {
			id: `fleet-move-${move.workspaceId}`,
			loading: `Moving to ${name}`,
			success: `Moved to ${name}`,
			error: (error: unknown) => ({
				message: `Not moved to ${name}`,
				description: error instanceof Error ? error.message : String(error),
			}),
		});
	}, []);
}
