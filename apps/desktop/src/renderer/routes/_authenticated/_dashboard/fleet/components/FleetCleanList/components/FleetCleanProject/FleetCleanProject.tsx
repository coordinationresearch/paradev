import { cn } from "@superset/ui/utils";
import { useMemo } from "react";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { getProjectChildrenWorkspaces } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/projectChildren";
import { useHeaderOpenMark } from "../../../../utils/openMark";
import { filedStages } from "../../../../utils/priorityRows";
import {
	FLEET_ICON_SLOT_CLASS,
	FLEET_SECTION_GAP,
	fleetProjectRowClass,
} from "../../../../utils/sidebarLayout";
import { FleetCleanProjectIcon } from "../../../FleetCleanProjectIcon";
import { FleetProjectNumber } from "../../../FleetProjectNumber";
import { FleetCleanFolder } from "../FleetCleanFolder";
import { FleetCleanRows } from "../FleetCleanRows";

/** A project in clean mode: its name over its stage folders, or over its rows with their stages when `isFlat`. */
export function FleetCleanProject({
	project,
	isFlat,
	onWorkspaceHover,
}: {
	project: DashboardSidebarProject;
	isFlat: boolean;
	onWorkspaceHover: (workspaceId: string) => void | Promise<void>;
}) {
	const rows = useMemo(
		() => getProjectChildrenWorkspaces(project.children),
		[project.children],
	);
	const stageOf = useMemo(() => filedStages([project]), [project]);
	const openMark = useHeaderOpenMark(false, rows);
	return (
		<div data-fleet-clean-project={project.id} className={FLEET_SECTION_GAP}>
			<div
				data-fleet-project={project.id}
				data-fleet-open={openMark}
				className={cn(
					"mx-2 flex items-center gap-1 rounded-md pr-1 pl-2",
					fleetProjectRowClass(null, openMark !== undefined),
					"hover:bg-transparent dark:hover:bg-transparent",
				)}
			>
				<div
					className={cn(
						"flex shrink-0 items-center justify-center",
						FLEET_ICON_SLOT_CLASS,
					)}
				>
					<FleetCleanProjectIcon project={project} />
					<FleetProjectNumber id={project.id} />
				</div>
				<span className="truncate">{project.name}</span>
			</div>
			{isFlat ? (
				<FleetCleanRows
					id={project.id}
					rows={rows}
					stageOf={stageOf}
					onWorkspaceHover={onWorkspaceHover}
				/>
			) : (
				project.children.map((child) =>
					child.type === "section" ? (
						<FleetCleanFolder
							key={child.section.id}
							section={child.section}
							onWorkspaceHover={onWorkspaceHover}
						/>
					) : (
						<FleetCleanRows
							key={child.workspace.id}
							id={child.workspace.id}
							rows={[child.workspace]}
							onWorkspaceHover={onWorkspaceHover}
						/>
					),
				)
			)}
		</div>
	);
}
