import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { cleanWaiting } from "../../utils/cleanRows";
import { FLEET_ICON_SLOT_CLASS } from "../../utils/sidebarLayout";
import { FleetCleanProjectIcon } from "../FleetCleanProjectIcon";
import { FleetProjectNumber } from "../FleetProjectNumber";

/** The projects clean mode isn't showing, each with how many of its sessions wait on the user. A press shows that one instead. */
export function FleetCleanProjectStrip({
	projects,
	onPick,
}: {
	projects: readonly DashboardSidebarProject[];
	onPick: (projectId: string) => void;
}) {
	if (projects.length === 0) return null;
	return (
		<div
			data-fleet-clean-strip=""
			className="flex shrink-0 flex-wrap gap-x-0.5 gap-y-0.5 border-border border-t px-1.5 py-1.5"
		>
			{projects.map((project) => {
				const waiting = cleanWaiting(project);
				return (
					<Tooltip key={project.id} delayDuration={500}>
						<TooltipTrigger asChild>
							<button
								type="button"
								aria-label={`${project.name}, ${waiting} waiting on you`}
								onClick={() => onPick(project.id)}
								className="flex h-7 items-center gap-1 rounded-md px-1.5 text-muted-foreground text-xs tabular-nums transition-colors hover:bg-fill-hover hover:text-foreground"
							>
								<span
									className={cn(
										"flex shrink-0 items-center justify-center",
										FLEET_ICON_SLOT_CLASS,
									)}
								>
									<FleetCleanProjectIcon project={project} />
									<FleetProjectNumber id={project.id} />
								</span>
								{waiting > 0 && waiting}
							</button>
						</TooltipTrigger>
						<TooltipContent side="top">{project.name}</TooltipContent>
					</Tooltip>
				);
			})}
		</div>
	);
}
