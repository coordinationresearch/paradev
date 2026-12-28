import { useNavigate } from "@tanstack/react-router";
import { usePullRequestLinkPolicy } from "renderer/lib/clickPolicy";
import { openPullRequestLink } from "renderer/lib/github/openPullRequestLink";
import { PullRequestStatusBadge } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarWorkspaceItem/components/DashboardSidebarWorkspaceHoverCardContent/components/PullRequestStatusBadge";
import type { DashboardSidebarWorkspacePullRequest } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { navigateToWorkspace } from "renderer/routes/_authenticated/_dashboard/utils/workspace-navigation";
import { usePullRequestPaneIntent } from "renderer/stores/pull-request-pane-intent";

/** The session's PR on one line, which opens it as the row's symbol did. */
export function CardPullRequest({
	workspaceId,
	pullRequest,
}: {
	workspaceId: string;
	pullRequest: DashboardSidebarWorkspacePullRequest;
}) {
	const navigate = useNavigate();
	const linkPolicy = usePullRequestLinkPolicy();
	const { state, checks, title, number, url } = pullRequest;
	const isOpen = state === "open" || state === "queued";
	const failing = isOpen
		? checks.filter(({ status }) => status === "failure").length
		: 0;
	return (
		<button
			type="button"
			aria-label={`Open pull request #${number}`}
			onClick={(event) =>
				openPullRequestLink(
					url,
					linkPolicy.getAction(event),
					(ref, placement) => {
						usePullRequestPaneIntent
							.getState()
							.request({ workspaceId, ...ref, placement });
						void navigateToWorkspace(workspaceId, navigate);
					},
				)
			}
			className="-mx-1.5 flex w-[calc(100%+12px)] items-center gap-1.5 rounded px-1.5 py-0.5 text-left text-xs text-muted-foreground hover:bg-foreground/[0.07] hover:text-foreground"
		>
			<PullRequestStatusBadge state={state} />
			<span className="min-w-0 flex-1 truncate">{title}</span>
			{failing > 0 && (
				<span className="shrink-0 text-destructive">
					{failing} check{failing === 1 ? "" : "s"} failing
				</span>
			)}
		</button>
	);
}
