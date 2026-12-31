import { cn } from "@superset/ui/utils";
import { LuTerminal } from "react-icons/lu";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { ProjectThumbnail } from "renderer/routes/_authenticated/components/ProjectThumbnail";
import { CLEAN_SESSIONS_ID } from "../../utils/cleanRows";
import { FLEET_ICON_SIZE } from "../../utils/sidebarLayout";

/** A project's icon in clean mode, or the one Sessions has. */
export function FleetCleanProjectIcon({
	project,
}: {
	project: DashboardSidebarProject;
}) {
	return project.id === CLEAN_SESSIONS_ID ? (
		<span
			className={cn(
				"flex items-center justify-center rounded-sm border border-foreground/10 bg-muted text-muted-foreground",
				FLEET_ICON_SIZE,
			)}
		>
			<LuTerminal className="size-3" />
		</span>
	) : (
		<ProjectThumbnail
			projectName={project.name}
			iconUrl={project.iconUrl}
			color={project.color}
			className={FLEET_ICON_SIZE}
		/>
	);
}
