import { toast } from "@superset/ui/sonner";
import { useCallback } from "react";
import { electronTrpcClient } from "renderer/lib/trpc-client";

interface FleetMerge {
	workspaceId: string;
	/** The Mac both sessions are on. */
	hostId: string;
	into: string;
	/** The other session's name. */
	name: string;
}

/** Merges a session into another. The toast stays up until it has. */
export function useFleetMerge() {
	return useCallback(({ name, ...merge }: FleetMerge) => {
		toast.promise(electronTrpcClient.window.mergeFleetSession.mutate(merge), {
			id: `fleet-move-${merge.workspaceId}`,
			loading: `Merging into ${name}`,
			success: `Merged into ${name}`,
			error: (error: unknown) => ({
				message: `Not merged into ${name}`,
				description: error instanceof Error ? error.message : String(error),
			}),
		});
	}, []);
}
