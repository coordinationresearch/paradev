import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { useFleetQuietProject } from "../../hooks/useFleetQuietProject";
import { FLEET_HIDDEN, FLEET_INACTIVE } from "../../utils/projectTiers";
import {
	fleetProjectSectionClass,
	fleetQuietProjectClass,
} from "../../utils/sidebarLayout";

/**
 * A project's box, a card outside Inactive and Hidden, faded while nothing in it is ongoing.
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
	const inTier =
		project.groupId === FLEET_INACTIVE || project.groupId === FLEET_HIDDEN;
	return (
		<div
			data-fleet-quiet={isQuiet || undefined}
			data-fleet-level={inTier ? undefined : ""}
			className={cn(
				fleetProjectSectionClass(project.groupId),
				fleetQuietProjectClass(project.groupId, isQuiet),
			)}
		>
			{children}
		</div>
	);
}
