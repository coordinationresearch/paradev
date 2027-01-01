import type { ReactNode } from "react";
import { DashboardSidebarLaneBody } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarLaneBody";
import { useDashboardSidebarDnd } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/hooks/useSidebarDnd";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { useFleetDragInPlace } from "../../hooks/useFleetDragInPlace";
import { FLEET_HIDDEN, FLEET_INACTIVE } from "../../utils/projectTiers";
import { useTierCollapseStore } from "../../utils/tierCollapse";
import { FleetTierHeader } from "./components/FleetTierHeader";

const EMPTY_INACTIVE = "Drag a project here to set it aside";

/**
 * Under Projects: Inactive, faded and in sight, then Hidden, folded.
 * A filter opens
 * both and drops the ones it empties; a drag shows an empty Hidden so a
 * project can go in.
 */
export function FleetProjectTiers({
	inactive,
	hidden,
	isFilterActive,
	renderInactive,
	renderHidden,
}: {
	inactive: DashboardSidebarProject[];
	hidden: DashboardSidebarProject[];
	isFilterActive: boolean;
	renderInactive: (projects: DashboardSidebarProject[]) => ReactNode;
	renderHidden: (projects: DashboardSidebarProject[]) => ReactNode;
}) {
	const collapsed = useTierCollapseStore((state) => state.collapsed);
	const toggle = useTierCollapseStore((state) => state.toggle);
	const { activeType } = useDashboardSidebarDnd();
	useFleetDragInPlace();
	const inactiveFolded = collapsed.inactive && !isFilterActive;
	const hiddenFolded = collapsed.hidden && !isFilterActive;
	const showsInactive = inactive.length > 0 || !isFilterActive;
	const showsHidden = hidden.length > 0 || activeType === "project";
	return (
		<>
			{showsInactive && (
				<div className="mt-(--fleet-section-gap)" data-fleet-tier="inactive">
					<FleetTierHeader
						groupId={FLEET_INACTIVE}
						label={inactiveFolded ? `Inactive ${inactive.length}` : "Inactive"}
						isCollapsed={inactiveFolded}
						onToggle={() => toggle("inactive")}
					/>
					<DashboardSidebarLaneBody isCollapsed={inactiveFolded}>
						{renderInactive(inactive)}
						{inactive.length === 0 && (
							<div className="px-4 py-1 text-xs text-muted-foreground/70">
								{EMPTY_INACTIVE}
							</div>
						)}
					</DashboardSidebarLaneBody>
				</div>
			)}
			{showsHidden && (
				<div className="mt-(--fleet-section-gap)" data-fleet-tier="hidden">
					<FleetTierHeader
						groupId={FLEET_HIDDEN}
						label={`Hidden ${hidden.length}`}
						isCollapsed={hiddenFolded}
						onToggle={() => toggle("hidden")}
					/>
					<DashboardSidebarLaneBody isCollapsed={hiddenFolded}>
						{renderHidden(hidden)}
					</DashboardSidebarLaneBody>
				</div>
			)}
		</>
	);
}
