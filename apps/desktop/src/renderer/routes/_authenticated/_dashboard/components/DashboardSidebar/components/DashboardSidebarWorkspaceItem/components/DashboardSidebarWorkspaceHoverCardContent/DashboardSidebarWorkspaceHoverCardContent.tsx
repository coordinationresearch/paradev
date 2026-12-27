import { Plural, Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { Kbd, KbdGroup } from "@superset/ui/kbd";
import type { ReactNode } from "react";
import { FaGithub } from "react-icons/fa";
import { LuGlobe, LuTriangleAlert } from "react-icons/lu";
import type { DiffStats } from "renderer/hooks/host-service/useDiffStats";
import { useHotkeyDisplay } from "renderer/hotkeys";
import { FleetHoverBranch } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetHoverBranch";
import { FleetHoverSaid } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetHoverSaid";
import type { FleetSaid } from "shared/types/fleet-said";
import type { DashboardSidebarWorkspace } from "../../../../types";
import { BoxResourcesSection } from "./components/BoxResourcesSection";
import { ChecksList } from "./components/ChecksList";
import { ChecksSummary } from "./components/ChecksSummary";
import { LinkedTaskSection } from "./components/LinkedTaskSection";
import { PullRequestStatusBadge } from "./components/PullRequestStatusBadge";
import { ReviewStatus } from "./components/ReviewStatus";

interface DashboardSidebarWorkspaceHoverCardContentProps {
	workspace: DashboardSidebarWorkspace;
	diffStats: DiffStats | null;
	onEditBranchClick?: (branchName: string) => void;
	devChatLink?: ReactNode;
	said?: FleetSaid | null;
}

export function DashboardSidebarWorkspaceHoverCardContent({
	workspace,
	diffStats,
	onEditBranchClick,
	devChatLink,
	said,
}: DashboardSidebarWorkspaceHoverCardContentProps) {
	const {
		branch,
		pullRequest,
		repoUrl,
		branchExistsOnRemote,
		previewUrl,
		needsRebase,
		behindCount,
		taskId,
	} = workspace;
	const { keys: openPRDisplay } = useHotkeyDisplay("OPEN_PR");
	const hasOpenPRShortcut = !(
		openPRDisplay.length === 1 && openPRDisplay[0] === "Unassigned"
	);

	const previewButton = previewUrl ? (
		<Button
			variant="outline"
			size="sm"
			className="w-full h-7 text-xs gap-1.5"
			asChild
		>
			<a href={previewUrl} target="_blank" rel="noopener noreferrer">
				<LuGlobe className="size-3" />
				<Trans>Open Preview</Trans>
			</a>
		</Button>
	) : null;

	return (
		<div className="space-y-3">
			{said && <FleetHoverSaid said={said} />}

			{devChatLink}

			{taskId && <LinkedTaskSection taskId={taskId} />}

			{workspace.hostType === "cloud" && (
				<BoxResourcesSection key={workspace.id} workspaceId={workspace.id} />
			)}

			{needsRebase && (
				<div className="flex items-center gap-2 text-amber-500 text-xs bg-amber-500/10 px-2 py-1.5 rounded-md">
					<LuTriangleAlert className="size-3.5 shrink-0" />
					<span>
						{behindCount != null ? (
							<Plural
								value={behindCount}
								one="Behind main by # commit, needs rebase"
								other="Behind main by # commits, needs rebase"
							/>
						) : (
							<Trans>Behind main by ? commits, needs rebase</Trans>
						)}
					</span>
				</div>
			)}

			{pullRequest ? (
				<div className="pt-2 border-t border-border space-y-2">
					<div className="flex items-center justify-between">
						<div className="flex items-center gap-1.5 flex-wrap">
							<span className="text-xs font-medium text-muted-foreground">
								#{pullRequest.number}
							</span>
							<PullRequestStatusBadge state={pullRequest.state} />
							{(pullRequest.state === "open" ||
								pullRequest.state === "queued") &&
								pullRequest.reviewDecision && (
									<ReviewStatus
										status={pullRequest.reviewDecision}
										requestedReviewers={pullRequest.requestedReviewers}
									/>
								)}
						</div>
						{diffStats &&
							(diffStats.additions > 0 || diffStats.deletions > 0) && (
								<div className="flex items-center gap-1.5 text-xs font-mono shrink-0">
									{diffStats.additions > 0 && (
										<span className="text-emerald-500">
											+{diffStats.additions}
										</span>
									)}
									{diffStats.deletions > 0 && (
										<span className="text-destructive">
											-{diffStats.deletions}
										</span>
									)}
								</div>
							)}
					</div>

					<p className="text-xs leading-relaxed line-clamp-2">
						{pullRequest.title}
					</p>

					{(pullRequest.state === "open" || pullRequest.state === "queued") && (
						<div className="space-y-2 pt-1">
							<div className="flex items-center gap-2 text-xs">
								<ChecksSummary
									checks={pullRequest.checks}
									status={pullRequest.checksStatus}
								/>
							</div>
							{pullRequest.checks.length > 0 && (
								<ChecksList checks={pullRequest.checks} />
							)}
						</div>
					)}

					<Button
						variant="outline"
						size="sm"
						className="w-full mt-1 h-7 text-xs gap-1.5"
						asChild
					>
						<a href={pullRequest.url} target="_blank" rel="noopener noreferrer">
							<FaGithub className="size-3" />
							<Trans>View on GitHub</Trans>
							{hasOpenPRShortcut && (
								<KbdGroup className="ml-auto">
									{openPRDisplay.map((key) => (
										<Kbd key={key} className="h-4 min-w-4 text-[10px]">
											{key}
										</Kbd>
									))}
								</KbdGroup>
							)}
						</a>
					</Button>
					{previewButton}
				</div>
			) : previewButton ? (
				<div className="pt-2 border-t border-border">{previewButton}</div>
			) : null}

			<FleetHoverBranch
				branch={branch}
				githubUrl={
					repoUrl && branchExistsOnRemote ? `${repoUrl}/tree/${branch}` : null
				}
				onEdit={onEditBranchClick}
			/>
		</div>
	);
}
