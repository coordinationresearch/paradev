import { cn } from "@superset/ui/utils";
import { useMemo } from "react";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { getProjectChildrenWorkspaces } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/projectChildren";
import { ProjectThumbnail } from "renderer/routes/_authenticated/components/ProjectThumbnail";
import { useHeaderOpenMark } from "../../../../utils/openMark";
import {
	FLEET_ICON_SIZE,
	FLEET_ICON_SLOT_CLASS,
	fleetProjectRowClass,
} from "../../../../utils/sidebarLayout";
import { stageCounts } from "../../../../utils/stageCounts";
import { FleetProjectNumber } from "../../../FleetProjectNumber";
import { FleetStageCounts } from "../../../FleetStageCounts";

/**
 * A pinned copy of a project's row, laid out as the row in the list is so that
 * nothing shifts as one takes over from the other. An open project shows its
 * counts here, since its rows may be out of view.
 */
export function FleetPinnedHeader({
	project,
	onJump,
	onPress,
}: {
	project: DashboardSidebarProject;
	onJump: (projectId: string) => void;
	/** A press that may turn into a drag. */
	onPress: (projectId: string, press: MouseEvent, pin: HTMLElement) => void;
}) {
	const workspaces = useMemo(
		() => getProjectChildrenWorkspaces(project.children),
		[project.children],
	);
	const counts = useMemo(
		() => stageCounts(project.children),
		[project.children],
	);
	const openMark = useHeaderOpenMark(project.isCollapsed, workspaces);
	return (
		<button
			type="button"
			tabIndex={-1}
			data-fleet-pinned-project={project.id}
			data-fleet-open={openMark}
			// The click only scrolls, so the terminal keeps the keyboard.
			onMouseDown={(event) => {
				event.preventDefault();
				onPress(project.id, event.nativeEvent, event.currentTarget);
			}}
			onClick={() => onJump(project.id)}
			className={cn(
				"mx-2 flex shrink-0 items-center rounded-md pr-1 pl-2 text-left",
				"hover:bg-fill-hover",
				fleetProjectRowClass(project.groupId, openMark !== undefined),
				// Pinned rows touch, so each bar stops 1px short of its row's edges.
				"border-y border-transparent bg-clip-padding",
			)}
		>
			<span className={cn("mr-1 shrink-0", FLEET_ICON_SLOT_CLASS)}>
				<FleetProjectNumber id={project.id} />
				<ProjectThumbnail
					projectName={project.name}
					iconUrl={project.iconUrl}
					color={project.color}
					className={FLEET_ICON_SIZE}
				/>
			</span>
			<span className="min-w-0 flex-auto truncate">{project.name}</span>
			{/* The "+" slot's room in the list's row. */}
			<span className="ml-1 size-6 shrink-0" />
			{counts.total > 0 && <FleetStageCounts counts={counts} />}
		</button>
	);
}
