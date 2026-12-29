import { useFormat } from "@superset/i18n/react";
import { Button } from "@superset/ui/button";
import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import { BoxResourcesSection } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarWorkspaceItem/components/DashboardSidebarWorkspaceHoverCardContent/components/BoxResourcesSection";
import { LinkedTaskSection } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarWorkspaceItem/components/DashboardSidebarWorkspaceHoverCardContent/components/LinkedTaskSection";
import { useSidebarWorkspaceStatus } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/providers/DashboardSidebarWorkspaceStatusProvider";
import type { DashboardSidebarWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import type { FleetSaid } from "shared/types/fleet-said";
import type { Stage } from "../../utils/queue";
import { sessionCard } from "../../utils/sessionCard";
import { TONE_CLASS } from "../FleetRowTime";
import { CardActions, QUIET_BUTTON } from "./components/CardActions";
import { CardFooter } from "./components/CardFooter";
import { CardOpen } from "./components/CardOpen";
import { CardPullRequest } from "./components/CardPullRequest";
import { CardQuestions } from "./components/CardQuestions";

/**
 * The hover card of a session with a stage.
 * The row is only a name and a time, so the card says what the
 * session wants of the user, takes the user's answer, and holds what the row gave up: the
 * PR, the Mac and the type.
 */
export function FleetSessionCard({
	workspace,
	stage: rowStage,
	said,
	devChatLink,
	now,
	onOpen,
	onArchive,
	onHold,
	onClose,
}: {
	workspace: DashboardSidebarWorkspace;
	stage: Stage;
	said: FleetSaid | null;
	devChatLink?: ReactNode;
	now?: Date;
	/** Opens the session, as a click on its row does. */
	onOpen?: () => void;
	onArchive?: () => void;
	onHold: (isHeld: boolean) => void;
	onClose: () => void;
}) {
	const { formatCompactRelativeTime } = useFormat();
	const { status } = useSidebarWorkspaceStatus(workspace.id);
	const card = sessionCard({
		name: workspace.name,
		rowStage,
		said,
		isReachable: workspace.hostIsOnline !== false,
		isChoosing: status === "permission",
	});
	const { stage, text, asks, asked, unverified } = card;
	const isMoving = stage === "running" || stage === "peek";
	const canArchive = onArchive && (stage === "done" || stage === "later");
	const open = (
		<CardOpen
			workspaceId={workspace.id}
			stage={rowStage}
			showsPage={stage === "review" || stage === "peek"}
			className={cn(QUIET_BUTTON, "order-1")}
			onOpen={onOpen}
			onClose={onClose}
		/>
	);
	return (
		<div data-fleet-card={stage} className="space-y-2.5">
			<div className="flex items-baseline justify-between gap-3 text-[13px]">
				<span className="min-w-0 truncate font-semibold">
					<span className="mr-1.5">{card.icon}</span>
					{card.title}
				</span>
				<span
					className={cn("shrink-0 text-xs tabular-nums", TONE_CLASS[card.tone])}
				>
					{card.time || (said && formatCompactRelativeTime(said.at, now))}
				</span>
			</div>

			{asks.length > 0 && <CardQuestions asks={asks} />}
			{text && (
				<p className="line-clamp-6 break-words text-[13px] leading-[18px]">
					{text}
				</p>
			)}
			{!said && (
				<p className="text-muted-foreground text-xs">
					Nothing read from its Mac yet
				</p>
			)}
			{unverified && (
				<p className="line-clamp-3 break-words text-xs leading-4 text-muted-foreground">
					Not tested: {unverified}
				</p>
			)}
			{asked && (isMoving || said?.kind === "failed") && (
				<p className="line-clamp-2 break-words border-border border-l-2 pl-2 text-xs leading-4 text-muted-foreground">
					You: {asked}
				</p>
			)}

			{!said && open}
			{said && (
				<CardActions
					key={workspace.id}
					workspace={workspace}
					card={card}
					said={said}
					onHold={onHold}
					onSent={onClose}
				>
					{open}
					{canArchive && (
						<Button
							size="sm"
							variant="secondary"
							className="h-7 px-2.5 text-xs"
							onClick={() => {
								onClose();
								onArchive();
							}}
						>
							Archive
						</Button>
					)}
				</CardActions>
			)}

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
			<CardFooter workspace={workspace} now={now} />
		</div>
	);
}
