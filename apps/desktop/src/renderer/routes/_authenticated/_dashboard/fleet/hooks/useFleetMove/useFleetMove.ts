import { toast } from "@superset/ui/sonner";
import { useRouter } from "@tanstack/react-router";
import { useCallback } from "react";
import { electronTrpcClient } from "renderer/lib/trpc-client";
import { navigateToWorkspace } from "renderer/routes/_authenticated/_dashboard/utils/workspace-navigation";
import { useMovingSessionsStore } from "../../utils/movingSessions";

export interface FleetMove {
	workspaceId: string;
	/** The Mac the session is on. */
	hostId: string;
	/** A Mac's key in Fleet's list, an agent, or a project's id. */
	to: string;
	isProject?: boolean;
	/** What the user calls it. */
	name: string;
}

/** How long the toast that names the files left behind stays up. */
const LEFT_BEHIND_MS = 15_000;

/**
 * Moves a session to another Mac, agent or project. The toast stays up until it
 * has, and a refusal until it's closed. A session that changed projects has a new
 * workspace, which opens when the old one is still on screen.
 */
export function useFleetMove() {
	const router = useRouter({ warn: false });
	return useCallback(
		({ name, ...move }: FleetMove) => {
			const { start, end } = useMovingSessionsStore.getState();
			start(move.workspaceId, name);
			const moving = electronTrpcClient.window.moveFleetSession
				.mutate(move)
				.then(async (moved) => {
					const isOpen = router?.state.location.pathname
						.split("/")
						.includes(move.workspaceId);
					if (move.isProject && moved.workspaceId && isOpen)
						await navigateToWorkspace(moved.workspaceId, router.navigate, {
							replace: true,
						});
					return moved;
				})
				.finally(() => end(move.workspaceId));
			toast.promise(moving, {
				id: `fleet-move-${move.workspaceId}`,
				loading: `Moving to ${name}`,
				success: ({ left }) => ({
					message: `Moved to ${name}`,
					description: left ?? undefined,
					duration: left ? LEFT_BEHIND_MS : undefined,
				}),
				error: (error: unknown) => ({
					message: `Not moved to ${name}`,
					description: error instanceof Error ? error.message : String(error),
					duration: Number.POSITIVE_INFINITY,
				}),
			});
		},
		[router],
	);
}
