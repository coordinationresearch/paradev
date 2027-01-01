import {
	getStatusTooltip,
	StatusIndicator,
} from "renderer/screens/main/components/StatusIndicator";
import type { ActivePaneStatus } from "shared/tabs-types";
import type { DashboardSidebarWorkspace } from "../../../components/DashboardSidebar/types";
import { FleetMacMark } from "../FleetMacMark";
import { FleetRowDot } from "../FleetRowDot";

/**
 * All a row with a stage says beside its name and time: a red dot when its
 * agent stopped on an error, a blue one until the user opens its last reply,
 * a green one for its first minute, and its Mac
 * when that doesn't answer. The hover card has its Mac and type
 */
export function FleetRowTrouble({
	workspace,
	status,
	hasMac = false,
	isUnread = false,
	isNew = false,
}: {
	workspace: Pick<
		DashboardSidebarWorkspace,
		"hostId" | "hostType" | "hostIsOnline"
	>;
	status: ActivePaneStatus | null;
	/** The row already ends in its Mac, crossed out when it doesn't answer. */
	hasMac?: boolean;
	isUnread?: boolean;
	isNew?: boolean;
}) {
	return (
		<>
			{status === "failed" ? (
				<FleetRowDot kind="failed" label={getStatusTooltip("failed")}>
					<StatusIndicator status="failed" />
				</FleetRowDot>
			) : isUnread ? (
				<FleetRowDot kind="unread" label="Unread">
					<span className="size-1.5 rounded-full bg-blue-500" />
				</FleetRowDot>
			) : (
				isNew && (
					<FleetRowDot kind="new" label="New session">
						<span className="size-1.5 rounded-full bg-green-500" />
					</FleetRowDot>
				)
			)}
			{!hasMac && workspace.hostIsOnline === false && (
				<span
					data-fleet-offline=""
					className="flex min-w-4 shrink-0 items-center justify-center empty:hidden"
				>
					<FleetMacMark {...workspace} />
				</span>
			)}
		</>
	);
}
