import { Trans } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";
import type { HostWorkspaceItem } from "renderer/hooks/host-workspaces/useHostWorkspaces";
import { useNow } from "renderer/hooks/useNow";
import { useFleetHost } from "../../../../hooks/useFleetHost";
import { useFleetProjectName } from "../../../../hooks/useFleetProjectName";
import { useFleetSaid } from "../../../../hooks/useFleetSaid";
import { queueStage, readName } from "../../../../utils/queue";
import { sessionCard } from "../../../../utils/sessionCard";
import { sessionPreview } from "../../../../utils/sessionPreview";
import { TONE_CLASS } from "../../../FleetRowTime";
import { FleetSessionPictures } from "../../../FleetSessionPictures";
import { FleetSessionPreview } from "../../../FleetSessionPreview";

/** What a linked session is, where it runs and what it wants, to read only: a click on the link opens it. */
export function FleetSessionPeek({
	workspace,
}: {
	workspace: HostWorkspaceItem;
}) {
	const said = useFleetSaid(workspace);
	const now = useNow(15_000).getTime();
	const projectName = useFleetProjectName(workspace.projectId);
	const host = useFleetHost(workspace.hostId);
	const archived = workspace.archivedAt != null;
	const stage = archived ? null : queueStage(workspace);
	const card =
		stage && sessionCard({ name: workspace.name, rowStage: stage, said, now });
	const mac =
		host &&
		(workspace.hostReachable ? host.name : `${host.name} isn’t answering`);
	return (
		<div className="space-y-2">
			<div>
				<p className="line-clamp-2 break-words font-semibold text-[13px] leading-[18px]">
					{readName(workspace.name).title}
				</p>
				<p className="truncate text-muted-foreground text-xs">
					{[projectName, mac].filter(Boolean).join(" · ")}
				</p>
			</div>
			{archived && (
				<p className="text-muted-foreground text-xs">
					<Trans>Archived</Trans>
				</p>
			)}
			{card && (
				<p className="flex items-baseline justify-between gap-3 text-xs">
					<span className="min-w-0 truncate font-medium">
						{card.icon} {card.title}
					</span>
					<span className={cn("shrink-0 tabular-nums", TONE_CLASS[card.tone])}>
						{card.time}
					</span>
				</p>
			)}
			{card && (
				<FleetSessionPreview
					preview={sessionPreview({
						name: workspace.name,
						card,
						said,
						now,
					})}
					pictures={
						said && (
							<FleetSessionPictures
								workspaceId={workspace.id}
								line={said.line}
							/>
						)
					}
				/>
			)}
		</div>
	);
}
