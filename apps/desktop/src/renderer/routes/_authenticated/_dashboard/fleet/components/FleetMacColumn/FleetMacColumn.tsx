import { cn } from "@superset/ui/utils";
import { LuCloud } from "react-icons/lu";
import type { DashboardSidebarWorkspace } from "../../../components/DashboardSidebar/types";
import { FLEET_BUTTONS_HIDE_TYPE } from "../../utils/sidebarLayout";
import { FleetMacMark } from "../FleetMacMark";

/**
 * Where a session runs, at the right edge of a row that is otherwise its name
 * and time, while Settings, Fleet has it on. A session on
 * this Mac leaves the place empty, so the times still line up and the remote
 * ones stand out. The archive button takes the place on hover.
 */
export function FleetMacColumn({
	workspace,
	givesWay,
}: {
	workspace: Pick<
		DashboardSidebarWorkspace,
		"hostId" | "hostType" | "hostIsOnline"
	>;
	/** Hovering puts the archive button here. */
	givesWay: boolean;
}) {
	return (
		<span
			data-fleet-mac-column={workspace.hostType}
			className={cn(
				"flex h-5 w-4 shrink-0 items-center justify-center",
				givesWay && FLEET_BUTTONS_HIDE_TYPE,
			)}
		>
			{workspace.hostType === "cloud" ? (
				<LuCloud
					role="img"
					aria-label="Cloud"
					className="size-3.5 text-muted-foreground opacity-50"
				/>
			) : (
				<FleetMacMark {...workspace} />
			)}
		</span>
	);
}
