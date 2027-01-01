import { cn } from "@superset/ui/utils";
import { useNavigate } from "@tanstack/react-router";
import type { HostWorkspaceItem } from "renderer/hooks/host-workspaces/useHostWorkspaces";
import { navigateToWorkspace } from "renderer/routes/_authenticated/_dashboard/utils/workspace-navigation";
import { queueStage, readName } from "../../../../utils/queue";
import { shortTag } from "../../../../utils/rowName";
import { FLEET_GLASS_CLASSNAME } from "../../../FleetChatBox";
import { FleetMarkIcon } from "../../../FleetMarkIcon";
import { FleetRowEnd } from "../../../FleetRowEnd";
import { FleetRowTime } from "../../../FleetRowTime";
import { FleetSessionLink } from "../../../FleetSessionLink";
import { FleetSessionProjectIcon } from "../../../FleetSessionProjectIcon";
import { FleetStageIcon } from "../../../FleetStageIcon";

/** Another session, with its project, time and stage now. A press opens it. */
export function LinkedSessionPill({ session }: { session: HostWorkspaceItem }) {
	const navigate = useNavigate();
	const { priority, title, tag } = readName(session.name);
	const stage = queueStage(session);
	const { head, tone } = shortTag(tag);
	return (
		<FleetSessionLink workspaceId={session.id}>
			<button
				type="button"
				data-linked-session={session.id}
				className={cn(
					"relative flex h-7 min-w-0 cursor-pointer items-center gap-1 rounded-full px-2.5 @max-[11rem]/links:px-2 text-xs outline-none after:absolute after:inset-0 after:rounded-full after:transition-colors hover:after:bg-foreground/8 focus-visible:ring-1 focus-visible:ring-ring",
					FLEET_GLASS_CLASSNAME,
				)}
				// The longer name gives way first.
				style={{ flexShrink: title.length }}
				onClick={() => void navigateToWorkspace(session.id, navigate)}
			>
				<FleetSessionProjectIcon
					workspaceId={session.id}
					className="size-3.5 shrink-0"
				/>
				{priority && (
					<FleetMarkIcon priority={priority} className="size-3 shrink-0" />
				)}
				<span className="max-w-40 truncate font-medium" data-linked-name="">
					{title}
				</span>
				<FleetRowEnd
					time={
						<FleetRowTime
							head={head}
							tone={tone}
							className="@max-[11rem]/links:hidden"
						/>
					}
					stage={<FleetStageIcon stage={stage} />}
				/>
			</button>
		</FleetSessionLink>
	);
}
