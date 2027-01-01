import { cn } from "@superset/ui/utils";
import { useMemo } from "react";
import { useActiveOrganizationId } from "renderer/hooks/useActiveOrganizationId";
import { cloudTrpc } from "renderer/lib/cloud-trpc";
import type { DashboardSidebarWorkspaceHostType } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { useLocalHostService } from "renderer/routes/_authenticated/providers/LocalHostServiceProvider";
import { useFleetHost } from "../../hooks/useFleetHost";
import { useMacGone } from "../../utils/goneMacs";
import { macLook, useMacAnswering, useMacLoad } from "../../utils/macLoads";
import { macMarks } from "../../utils/macMarks";
import { FleetMacIcon } from "../FleetMacIcon";

/**
 * A row's Mac, for a workspace on another Mac; rows on
 * this Mac carry none. It is the Mac's SF Symbol from Fleet's list, or a
 * letter for a Mac with none there, in the row's gray at half strength
 *, amber when the Mac is busy and red when it is
 * overloaded: with a question mark while its load isn't
 * known, crossed out and fainter when the Mac doesn't answer, crossed out in red
 * once it is gone, fainter while that isn't known. It ends its row, flush with the other rows' times, and the
 * archive button takes its place on hover. Reads the host
 * roster the app already holds and never fetches it itself: `useKnownHosts`
 * keeps it fresh.
 */
export function FleetMacMark({
	hostId,
	hostType,
	hostIsOnline,
}: {
	hostId: string;
	hostType: DashboardSidebarWorkspaceHostType;
	hostIsOnline: boolean | null;
}) {
	const fleetHost = useFleetHost(hostId);
	const load = useMacLoad(hostId);
	const gone = useMacGone(hostId);
	const isAnswering = useMacAnswering(hostId);
	const remote = hostType === "remote-device";
	const organizationId = useActiveOrganizationId();
	const { machineId } = useLocalHostService();
	const { data: hosts } = cloudTrpc.host.roster.useQuery(
		{ organizationId: organizationId ?? "" },
		{
			enabled: remote && organizationId !== null,
			staleTime: Number.POSITIVE_INFINITY,
			refetchOnMount: false,
			refetchOnWindowFocus: false,
			refetchOnReconnect: false,
		},
	);
	const mark = useMemo(() => {
		if (!remote || !hosts) return null;
		const name = hosts.find((host) => host.machineId === hostId)?.name;
		if (!name) return null;
		const here = hosts
			.filter((host) => host.machineId === machineId)
			.map((host) => host.name);
		const letter = macMarks(
			hosts.map((host) => host.name),
			here,
		).get(name);
		return letter ? { name, letter } : null;
	}, [remote, hosts, hostId, machineId]);
	if (!remote || fleetHost === undefined) return null;

	const offline = hostIsOnline === false;
	const name = fleetHost?.name ?? mark?.name ?? "Another Mac";
	const { title, className, unknown } = macLook({
		name,
		online: hostIsOnline,
		gone,
		isAnswering,
		load,
	});
	return (
		<span
			role="img"
			aria-label={title}
			title={title}
			data-fleet-mac={name}
			data-fleet-load={load?.level}
			className={cn("flex h-5 shrink-0 items-center", className)}
		>
			{fleetHost?.image ? (
				<FleetMacIcon
					image={fleetHost.image}
					crossed={offline}
					unknown={unknown}
				/>
			) : (
				<span
					className={cn(
						"flex h-3.5 min-w-3.5 items-center justify-center rounded-[3px] bg-foreground/10 px-0.5 font-semibold text-[9px] leading-none",
						offline && "line-through",
					)}
				>
					{mark?.letter ?? name.slice(0, 1)}
					{unknown && "?"}
				</span>
			)}
		</span>
	);
}
