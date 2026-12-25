import { electronTrpc } from "renderer/lib/electron-trpc";

/**
 * A Mac's entry in Fleet's list: null when the list doesn't have it or
 * can't be read, and undefined until it is read.
 */
export function useFleetHost(hostId: string) {
	const { data, isError } = electronTrpc.window.getFleetHosts.useQuery(
		undefined,
		{
			staleTime: 60_000,
			refetchOnWindowFocus: true,
		},
	);
	if (isError && !data) return null;
	return data && (data[hostId] ?? null);
}
