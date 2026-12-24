import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { useFleetQuietProject } from "../../hooks/useFleetQuietProject";
import {
	fleetProjectSectionClass,
	fleetQuietProjectClass,
} from "../../utils/sidebarLayout";

/**
 * A project's box, faded while nothing in it is ongoing.
 * It reads every workspace's status here, so a status change re-renders this
 * box and not the rows in it.
 */
export function FleetProjectSection({
	project,
	children,
}: {
	project: DashboardSidebarProject;
	children: ReactNode;
}) {
	const isQuiet = useFleetQuietProject(project);
	return (
		<div
			data-fleet-quiet={isQuiet || undefined}
			className={cn(
				fleetProjectSectionClass(project.groupId),
				fleetQuietProjectClass(project.groupId, isQuiet),
			)}
		>
			{children}
		</div>
	);
}
