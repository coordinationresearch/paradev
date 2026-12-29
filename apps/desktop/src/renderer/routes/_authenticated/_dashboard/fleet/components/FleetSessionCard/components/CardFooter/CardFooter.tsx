import { useFormat } from "@superset/i18n/react";
import { toast } from "@superset/ui/sonner";
import { cn } from "@superset/ui/utils";
import { LuGitBranch } from "react-icons/lu";
import { useCopyToClipboard } from "renderer/hooks/useCopyToClipboard";
import type { DashboardSidebarWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { useFleetHost } from "../../../../hooks/useFleetHost";
import { macLook, useMacLoad } from "../../../../utils/macLoads";
import { TYPE_MARKS, useWorkspaceType } from "../../../../utils/typeMark";
import { FleetMacIcon } from "../../../FleetMacIcon";

/** Where the session runs, what kind it is and how old, and its branch to copy. */
export function CardFooter({
	workspace,
	now,
}: {
	workspace: DashboardSidebarWorkspace;
	now?: Date;
}) {
	const { hostId, hostType, hostIsOnline, branch, createdAt } = workspace;
	const { formatCompactRelativeTime } = useFormat();
	const { copyToClipboard } = useCopyToClipboard();
	const host = useFleetHost(hostId);
	const load = useMacLoad(hostId);
	const type = useWorkspaceType(workspace);
	const mark = type && TYPE_MARKS[type];
	const online = hostType === "local-device" ? true : hostIsOnline;
	const look = host && macLook({ name: host.name, online, load });
	return (
		<div className="flex items-center gap-2.5 border-border border-t pt-2 text-[11px] text-muted-foreground">
			{hostType === "cloud" ? (
				<span>Cloud</span>
			) : (
				host &&
				look && (
					<span className="flex min-w-0 items-center gap-1" title={look.title}>
						{host.image && (
							<span
								className={cn(
									"shrink-0",
									look.unknown ? "opacity-50" : look.className,
								)}
							>
								<FleetMacIcon image={host.image} crossed={online === false} />
							</span>
						)}
						<span className="truncate">
							{host.name}
							{online === false && " isn’t answering"}
						</span>
					</span>
				)
			)}
			{mark && (
				<span className="flex shrink-0 items-center gap-1">
					{/* The Mac symbol's box, so both words sit as far from their icons. */}
					<span className="flex size-4 items-center justify-center">
						<mark.Icon className="size-[11px]" strokeWidth={2.5} />
					</span>
					{mark.label}
				</span>
			)}
			{online !== false && (
				<span className="shrink-0">
					Made {formatCompactRelativeTime(createdAt, now)}
				</span>
			)}
			<button
				type="button"
				aria-label={`Copy the branch name, ${branch}`}
				title={branch}
				onClick={() => {
					copyToClipboard(branch)
						.then(() => toast.success("Copied the branch name"))
						.catch(() => toast.error("Couldn't copy the branch name"));
				}}
				className="-my-1 -mr-1 ml-auto flex size-5 shrink-0 items-center justify-center rounded hover:bg-foreground/10 hover:text-foreground"
			>
				<LuGitBranch className="size-3" />
			</button>
		</div>
	);
}
