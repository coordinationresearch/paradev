import type { ReactNode } from "react";
import { useNow } from "renderer/hooks/useNow";
import { BoxResourcesSection } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarWorkspaceItem/components/DashboardSidebarWorkspaceHoverCardContent/components/BoxResourcesSection";
import { LinkedTaskSection } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarWorkspaceItem/components/DashboardSidebarWorkspaceHoverCardContent/components/LinkedTaskSection";
import { useSidebarWorkspaceStatus } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/providers/DashboardSidebarWorkspaceStatusProvider";
import type { DashboardSidebarWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import type { FleetSaid } from "shared/types/fleet-said";
import type { Stage } from "../../utils/queue";
import { sessionCard } from "../../utils/sessionCard";
import { sessionPreview } from "../../utils/sessionPreview";
import { FleetSessionPreview } from "../FleetSessionPreview";
import { CardPullRequest } from "./components/CardPullRequest";

/**
 * The hover card of a session with a stage, to read only: the user answers in the
 * chat. The row already has its name, stage and time.
 */
export function FleetSessionCard({
	workspace,
	stage: rowStage,
	said,
	pictures,
	devChatLink,
}: {
	workspace: DashboardSidebarWorkspace;
	stage: Stage;
	said: FleetSaid | null;
	/** Its page's pictures, for a stage that shows them. */
	pictures?: ReactNode;
	devChatLink?: ReactNode;
}) {
	const { status } = useSidebarWorkspaceStatus(workspace.id);
	const { name } = workspace;
	const now = useNow(15_000).getTime();
	const isChoosing = status === "permission";
	const card = sessionCard({
		name,
		rowStage,
		said,
		isReachable: workspace.hostIsOnline !== false,
		isChoosing,
		now,
	});
	const preview = sessionPreview({ name, card, said, isChoosing, now });
	return (
		<div data-fleet-card={card.stage} className="space-y-2.5">
			<FleetSessionPreview preview={preview} pictures={pictures} />
			{devChatLink}
			{workspace.taskId && <LinkedTaskSection taskId={workspace.taskId} />}
			{workspace.hostType === "cloud" && (
				<BoxResourcesSection key={workspace.id} workspaceId={workspace.id} />
			)}
			{workspace.pullRequest && (
				<CardPullRequest
					workspaceId={workspace.id}
					pullRequest={workspace.pullRequest}
				/>
			)}
		</div>
	);
}
