import {
	getStatusTooltip,
	StatusIndicator,
} from "renderer/screens/main/components/StatusIndicator";
import type { ActivePaneStatus } from "shared/tabs-types";
import type { DashboardSidebarWorkspace } from "../../../components/DashboardSidebar/types";
import { FleetMacMark } from "../FleetMacMark";

/**
 * All a row with a stage says beside its name and time: its agent stopped on
 * an error, or its Mac doesn't answer. The hover card has its Mac and type
 *.
 */
export function FleetRowTrouble({
	workspace,
	status,
	hasMac = false,
}: {
	workspace: Pick<
		DashboardSidebarWorkspace,
		"hostId" | "hostType" | "hostIsOnline"
	>;
	status: ActivePaneStatus | null;
	/** The row already ends in its Mac, crossed out when it doesn't answer. */
	hasMac?: boolean;
}) {
	return (
		<>
			{status === "failed" && (
				<span
					role="img"
					aria-label={getStatusTooltip("failed")}
					title={getStatusTooltip("failed")}
				>
					<StatusIndicator status="failed" />
				</span>
			)}
			{!hasMac && workspace.hostIsOnline === false && (
				<FleetMacMark {...workspace} />
			)}
		</>
	);
}
