import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { navigateToWorkspace } from "renderer/routes/_authenticated/_dashboard/utils/workspace-navigation";
import type { FleetRecovered } from "shared/types/fleet-recovery";
import { useMacSilent } from "../../utils/goneMacs";
import {
	type RecoveryNotice,
	recoveryNotice,
	rereadAfterMs,
	withRecovered,
} from "../../utils/recoveryNotice";

const FRESH_MS = 60_000;

const pressed = (
	state: FleetRecovered["state"],
	why: string | null = null,
): FleetRecovered => ({ state, mac: null, workspaceId: null, why });

/**
 * Whether the open session can continue on another Mac, and the two buttons
 * for it. One reading covers every session of that Mac: it takes seconds, so
 * it runs once the Mac has been silent for 10 minutes and when the user comes back.
 */
export function useFleetRecovery({
	workspaceId,
	hostId,
	isGone,
}: {
	workspaceId: string;
	hostId: string;
	isGone: boolean;
}): {
	notice: RecoveryNotice | null;
	onContinue: () => void;
	onOpen: (workspaceId: string) => void;
	/** Reads again when no copy could be offered. */
	onRetry: () => void;
} {
	const navigate = useNavigate();
	const utils = electronTrpc.useUtils();
	const isAsked = useMacSilent(hostId) && isGone;
	const { data } = electronTrpc.window.getFleetRecovery.useQuery(
		{ hostId },
		{
			enabled: isAsked,
			staleTime: FRESH_MS,
			gcTime: Number.POSITIVE_INFINITY,
			retry: false,
			refetchOnWindowFocus: true,
			refetchInterval: ({ state }) => rereadAfterMs(state.data, workspaceId),
			refetchIntervalInBackground: true,
		},
	);
	// The pill stays mounted between two sessions, so a switch alone reads nothing.
	useEffect(() => {
		if (!workspaceId || !isAsked) return;
		void utils.window.getFleetRecovery.prefetch(
			{ hostId },
			{ staleTime: FRESH_MS, retry: false },
		);
	}, [workspaceId, hostId, isAsked, utils]);
	const start = electronTrpc.window.startFleetRecovery.useMutation();
	const notice = isAsked ? recoveryNotice(data, workspaceId) : null;

	return {
		notice,
		onContinue: () => {
			if (notice?.kind !== "offer") return;
			const show = (recovered: FleetRecovered) =>
				utils.window.getFleetRecovery.setData({ hostId }, (answer) =>
					withRecovered(answer, workspaceId, recovered),
				);
			show(pressed("starting"));
			// Not the mutation's own callbacks: those stop when the user leaves the session.
			void start
				.mutateAsync({ workspaceId, isPartly: notice.isPartly })
				.then(show, (error: unknown) =>
					show(
						pressed(
							"refused",
							error instanceof Error ? error.message : String(error),
						),
					),
				)
				.finally(() => utils.window.getFleetRecovery.invalidate({ hostId }));
		},
		onRetry: () => {
			if (notice?.kind !== "cannot") return;
			void utils.window.getFleetRecovery.invalidate({ hostId });
		},
		onOpen: (made) => void navigateToWorkspace(made, navigate),
	};
}
