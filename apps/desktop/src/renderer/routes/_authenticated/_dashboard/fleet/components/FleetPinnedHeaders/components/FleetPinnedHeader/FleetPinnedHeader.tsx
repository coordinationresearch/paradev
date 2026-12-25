import { cn } from "@superset/ui/utils";
import { useMemo } from "react";
import { useHidesActiveWorkspace } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/hooks/useHidesActiveWorkspace";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { getProjectChildrenWorkspaces } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/projectChildren";
import { ProjectThumbnail } from "renderer/routes/_authenticated/components/ProjectThumbnail";
import { fleetProjectRowClass } from "../../../../utils/sidebarLayout";
import { stageCounts } from "../../../../utils/stageCounts";
import { FleetStageCounts } from "../../../FleetStageCounts";

/**
 * A pinned copy of a project's row, laid out as the row in the list is so that
 * nothing shifts as one takes over from the other. An open project shows its
 * counts here, since its rows may be out of view.
 */
export function FleetPinnedHeader({
	project,
	onJump,
}: {
	project: DashboardSidebarProject;
	onJump: (projectId: string) => void;
}) {
	const workspaces = useMemo(
		() => getProjectChildrenWorkspaces(project.children),
		[project.children],
	);
	const counts = useMemo(
		() => stageCounts(project.children),
		[project.children],
	);
	const isActive = useHidesActiveWorkspace(project.isCollapsed, workspaces);
	return (
		<button
			type="button"
			tabIndex={-1}
			data-fleet-pinned-project={project.id}
			// The click only scrolls, so the terminal keeps the keyboard.
			onMouseDown={(event) => event.preventDefault()}
			onClick={() => onJump(project.id)}
			className={cn(
				"mx-2 flex shrink-0 items-center gap-2 rounded-md pr-8 pl-2 text-left",
				isActive ? "bg-fill-selected" : "hover:bg-fill-hover",
				fleetProjectRowClass(project.groupId, isActive),
				// Pinned rows touch, so each bar stops 1px short of its row's edges.
				"border-y border-transparent bg-clip-padding",
			)}
		>
			<ProjectThumbnail
				projectName={project.name}
				iconUrl={project.iconUrl}
				color={project.color}
				className="size-4"
			/>
			<span className="truncate">{project.name}</span>
			{counts.total > 0 && <FleetStageCounts counts={counts} />}
		</button>
	);
}
