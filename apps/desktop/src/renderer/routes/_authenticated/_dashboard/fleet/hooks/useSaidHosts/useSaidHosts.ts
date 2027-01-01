import { useMemo } from "react";
import { electronTrpc } from "renderer/lib/electron-trpc";

/**
 * The Macs whose stage hook can say what each session said last: this one,
 * and every Mac in Fleet's list, which someone with one Mac doesn't have.
 */
export function useSaidHosts(): string[] {
	const { data: hosts } = electronTrpc.window.getFleetHosts.useQuery(
		undefined,
		{ staleTime: 60_000 },
	);
	const { data: here } = electronTrpc.device.getMachineId.useQuery(undefined, {
		staleTime: Number.POSITIVE_INFINITY,
	});
	return useMemo(() => {
		const ids = new Set(Object.keys(hosts ?? {}));
		if (here) ids.add(here.machineId);
		return [...ids];
	}, [hosts, here]);
}
