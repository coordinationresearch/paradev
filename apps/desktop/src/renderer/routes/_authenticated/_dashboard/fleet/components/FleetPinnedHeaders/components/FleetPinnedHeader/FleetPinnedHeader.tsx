import { cn } from "@superset/ui/utils";
import { useMemo } from "react";
import type { DashboardSidebarProject } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import { getProjectChildrenWorkspaces } from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/utils/projectChildren";
import type { CleanViewProject } from "../../../../hooks/useCleanView";
import { useHeaderOpenMark } from "../../../../utils/openMark";
import {
	FLEET_ICON_SLOT_CLASS,
	fleetProjectRowClass,
} from "../../../../utils/sidebarLayout";
import { stageCounts } from "../../../../utils/stageCounts";
import { FleetCleanProjectIcon } from "../../../FleetCleanProjectIcon";
import { FleetProjectNumber } from "../../../FleetProjectNumber";
import { FleetStageCounts } from "../../../FleetStageCounts";

/**
 * A pinned copy of a project's row, laid out as the row in the list is so that
 * nothing shifts as one takes over from the other. An open project shows its
 * counts here, since its rows may be out of view. In By project they are the
 * list's own, dim where a stage is folded, and there's no "+" to leave room for.
 */
export function FleetPinnedHeader({
	project,
	clean,
	onJump,
	onPress,
}: {
	project: DashboardSidebarProject;
	/** Its row in By project, undefined in All. */
	clean?: CleanViewProject;
	onJump: (projectId: string) => void;
	/** A press that may turn into a drag. */
	onPress: (projectId: string, press: MouseEvent, pin: HTMLElement) => void;
}) {
	const workspaces = useMemo(
		() => getProjectChildrenWorkspaces(project.children),
		[project.children],
	);
	const counts = useMemo(
		() => clean?.counts ?? stageCounts(project.children),
		[clean?.counts, project.children],
	);
	const openMark = useHeaderOpenMark(!clean && project.isCollapsed, workspaces);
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
				fleetProjectRowClass(
					// By project draws every row that has sessions at full strength.
					clean ? null : project.groupId,
					openMark !== undefined,
				),
				// Pinned rows touch, so each bar stops 1px short of its row's edges.
				"border-y border-transparent bg-clip-padding",
			)}
		>
			<span className={cn("mr-1 shrink-0", FLEET_ICON_SLOT_CLASS)}>
				<FleetProjectNumber id={project.id} />
				<FleetCleanProjectIcon project={project} />
			</span>
			{clean ? (
				<span className="mr-1 min-w-8 shrink-[100000] truncate">
					{project.name}
				</span>
			) : (
				<>
					<span className="min-w-0 flex-auto truncate">{project.name}</span>
					{/* The "+" slot's room in the list's row. */}
					<span className="ml-1 size-6 shrink-0" />
				</>
			)}
			{(clean || counts.total > 0) && (
				<FleetStageCounts counts={counts} switches={clean?.switches} />
			)}
		</button>
	);
}
