import { cn } from "@superset/ui/utils";
import type { FleetLaunchMac } from "main/lib/fleet-launch";
import type { FleetLoad } from "main/lib/fleet-loads";
import type { ReactNode } from "react";
import { FleetMacIcon } from "../../components/FleetMacIcon";
import { macLook, useMacLoad } from "../../utils/macLoads";
import { useFleetHost } from "../useFleetHost";

type FleetHost = Pick<
	NonNullable<ReturnType<typeof useFleetHost>>,
	"name" | "image"
>;

const WHY: Record<string, string> = {
	"over-cap": "is over its load cap",
	busy: "is busy",
	sick: "is failing its health check",
	"no-project": "doesn't have this project",
	"no-sessions": "doesn't take new sessions",
};

export interface FleetMacPill {
	icon?: ReactNode;
	/** In place of the online dot. */
	load?: ReactNode;
	title?: string;
}

/**
 * How New Workspace's Mac button names the Mac a session starts on: its icon
 * and load, as the launcher's "New session on" does. Why the launcher moved it
 * there is in the tooltip only. What Fleet doesn't know stays as upstream has it.
 */
export function useFleetMacPill(
	hostId: string | null,
	moved: FleetLaunchMac | null,
): FleetMacPill {
	return macPill(useFleetHost(hostId ?? ""), useMacLoad(hostId ?? ""), moved);
}

export function macPill(
	host: FleetHost | null | undefined,
	load: FleetLoad | null,
	moved: FleetLaunchMac | null,
): FleetMacPill {
	const why = moved && WHY[moved.why];
	const reason = why ? `${moved.fromLabel} ${why}` : null;
	const look = host && load && macLook({ name: host.name, online: true, load });
	return {
		icon: host?.image && <FleetMacIcon image={host.image} />,
		load: look && load && (
			<span
				data-fleet-load={load.level}
				className={cn(
					"shrink-0 tabular-nums",
					load.level !== "ok" && look.className,
				)}
			>
				<span className="max-sm:hidden">{load.perCore.toFixed(1)}/core</span>
				{/* Under 640px the names need the number's room. */}
				<span
					className={cn(
						"block size-1.5 rounded-full sm:hidden",
						load.level === "ok" ? "bg-emerald-500" : "bg-current",
					)}
				/>
			</span>
		),
		title: [look?.title, reason].filter(Boolean).join(". ") || undefined,
	};
}
