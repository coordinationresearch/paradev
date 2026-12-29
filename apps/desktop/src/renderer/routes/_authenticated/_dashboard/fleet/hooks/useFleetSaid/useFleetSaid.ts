import { useEffect } from "react";
import { electronTrpc } from "renderer/lib/electron-trpc";

const FRESH_MS = 15_000;

/**
 * What the pointed-at workspace's agent said last; null when its Mac has
 * nothing or can't be reached. Each Mac is read once up front, so a card opens
 * with its words, and read again when a card opens on an answer over 15 s old.
 */
export function useFleetSaid(
	workspace: { id: string; hostId: string } | null,
	/** How often to read it again, for words that stay on screen. */
	refetchInterval: number | false = false,
) {
	const { data: hosts } = electronTrpc.window.getFleetHosts.useQuery(
		undefined,
		{ staleTime: 60_000 },
	);
	const utils = electronTrpc.useUtils();
	useEffect(() => {
		for (const hostId of Object.keys(hosts ?? {})) {
			void utils.window.getFleetSaid.prefetch(
				{ hostId },
				{ staleTime: FRESH_MS, retry: false },
			);
		}
	}, [hosts, utils]);
	const hostId = workspace?.hostId ?? "";
	const { data } = electronTrpc.window.getFleetSaid.useQuery(
		{ hostId },
		{
			enabled: !!hosts?.[hostId],
			staleTime: FRESH_MS,
			refetchInterval,
			gcTime: Number.POSITIVE_INFINITY,
			retry: false,
			refetchOnWindowFocus: false,
		},
	);
	const pointedAt = workspace?.id;
	useEffect(() => {
		if (!pointedAt || !hosts?.[hostId]) return;
		void utils.window.getFleetSaid.prefetch(
			{ hostId },
			{ staleTime: FRESH_MS, retry: false },
		);
	}, [pointedAt, hostId, hosts, utils]);
	return (workspace && data?.[workspace.id]) ?? null;
}
