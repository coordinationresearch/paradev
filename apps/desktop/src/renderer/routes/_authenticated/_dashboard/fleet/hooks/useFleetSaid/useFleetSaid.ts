import { useEffect } from "react";
import { electronTrpc } from "renderer/lib/electron-trpc";

const FRESH_MS = 15_000;
/** Kept for good: the cache drops an unread answer after 5 minutes. */
const READ_AHEAD = {
	staleTime: FRESH_MS,
	gcTime: Number.POSITIVE_INFINITY,
	retry: false,
};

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
			void utils.window.getFleetSaid.prefetch({ hostId }, READ_AHEAD);
		}
	}, [hosts, utils]);
	const hostId = workspace?.hostId ?? "";
	const { data } = electronTrpc.window.getFleetSaid.useQuery(
		{ hostId },
		{
			enabled: !!hosts?.[hostId],
			...READ_AHEAD,
			refetchInterval,
			refetchOnWindowFocus: false,
		},
	);
	const pointedAt = workspace?.id;
	useEffect(() => {
		if (!pointedAt || !hosts?.[hostId]) return;
		void utils.window.getFleetSaid.prefetch({ hostId }, READ_AHEAD);
	}, [pointedAt, hostId, hosts, utils]);
	return (workspace && data?.[workspace.id]) ?? null;
}
