import { DashboardSidebarCollapsible } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarCollapsible";
import { DashboardSidebarGroupHeader } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/components/DashboardSidebarGroupHeader";
import type { DashboardSidebarSection } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { useFleetSettings } from "../../../../utils/fleetSettings";
import { useHeaderOpenMark } from "../../../../utils/openMark";
import { folderStage } from "../../../../utils/orderSidebar";
import { FLEET_FOLDER_HEADER_CLASS } from "../../../../utils/sidebarLayout";
import { FleetFolderLabel } from "../../../FleetFolderLabel";
import { FleetCleanRows } from "../FleetCleanRows";

/** One stage of the listed project. Closed, that stage is closed in every project. */
export function FleetCleanFolder({
	section,
	onWorkspaceHover,
}: {
	section: DashboardSidebarSection;
	onWorkspaceHover: (workspaceId: string) => void | Promise<void>;
}) {
	const stage = folderStage(section.name);
	const isFolded = useFleetSettings(
		(state) => stage !== null && state.cleanFolded.includes(stage),
	);
	const toggle = useFleetSettings((state) => state.toggleCleanFolder);
	const openMark = useHeaderOpenMark(isFolded, section.workspaces);
	return (
		<div
			data-fleet-clean-folder={stage}
			className="[&_[data-fleet-icons]]:hidden"
		>
			<DashboardSidebarGroupHeader
				label={
					<FleetFolderLabel
						name={section.name}
						count={section.workspaces.length}
						sectionId={section.id}
					/>
				}
				isCollapsed={isFolded}
				isActive={openMark !== undefined}
				data-fleet-open={openMark}
				className={FLEET_FOLDER_HEADER_CLASS}
				onToggleCollapse={() => stage && toggle(stage)}
			/>
			<DashboardSidebarCollapsible isCollapsed={isFolded}>
				<FleetCleanRows
					id={section.id}
					rows={section.workspaces}
					onWorkspaceHover={onWorkspaceHover}
				/>
			</DashboardSidebarCollapsible>
		</div>
	);
}
