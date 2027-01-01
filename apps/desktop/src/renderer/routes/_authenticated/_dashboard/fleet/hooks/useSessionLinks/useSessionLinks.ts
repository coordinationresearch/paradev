import { useMemo } from "react";
import { electronTrpc } from "renderer/lib/electron-trpc";
import { useHostWorkspacesSelector } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import type { FleetLink } from "shared/types/fleet-links";
import { movedSessions } from "../../utils/movedSessions";

/** Each read runs a command on every Mac. */
const REFRESH_MS = 60_000;

/**
 * How this session and others referred to each other. The other session can be
 * on any Mac, and each Mac knows only what its own sessions said.
 */
export function useSessionLinks(
	workspaceId: string,
	isActive: boolean,
): FleetLink[] {
	const { data: hosts } = electronTrpc.window.getFleetHosts.useQuery(
		undefined,
		{ staleTime: 60_000 },
	);
	const reads = electronTrpc.useQueries((t) =>
		Object.keys(hosts ?? {}).map((hostId) =>
			t.window.getFleetLinks(
				{ hostId },
				{
					enabled: isActive,
					staleTime: REFRESH_MS,
					gcTime: Number.POSITIVE_INFINITY,
					refetchInterval: REFRESH_MS,
					retry: false,
				},
			),
		),
	);
	const live = useHostWorkspacesSelector(({ workspaces }) => workspaces);
	const archived = useHostWorkspacesSelector(
		({ archivedWorkspaces }) => archivedWorkspaces,
	);
	const moved = useMemo(
		() => movedSessions([...live, ...archived]),
		[live, archived],
	);
	const rows = reads.map(({ data }) => data);
	// biome-ignore lint/correctness/useExhaustiveDependencies: the array is new on each draw, what it holds isn't
	return useMemo(
		() =>
			rows.flatMap(
				(links) =>
					links
						?.map((link) => ({
							...link,
							from: moved.get(link.from) ?? link.from,
							to: moved.get(link.to) ?? link.to,
						}))
						.filter(
							({ from, to }) => from === workspaceId || to === workspaceId,
						) ?? [],
			),
		[workspaceId, moved, ...rows],
	);
}
