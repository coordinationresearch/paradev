import { electronTrpc } from "renderer/lib/electron-trpc";
import { useSaidHosts } from "../../hooks/useSaidHosts";
import { useFleetSettings } from "../../utils/fleetSettings";

const REREAD_MS = 30_000;

/** Reads each Mac's last words once for every Detailed row on it, while the rows are Detailed. */
export function FleetSaidReader() {
	const isDetailed = useFleetSettings(
		({ rowHeight }) => rowHeight === "detailed",
	);
	const hostIds = useSaidHosts();
	electronTrpc.useQueries((t) =>
		(isDetailed ? hostIds : []).map((hostId) =>
			t.window.getFleetSaid(
				{ hostId },
				{
					staleTime: REREAD_MS,
					gcTime: Number.POSITIVE_INFINITY,
					refetchInterval: REREAD_MS,
					refetchOnWindowFocus: false,
					retry: false,
					notifyOnChangeProps: [],
				},
			),
		),
	);
	return null;
}
