import type {
	DashboardSidebarPinnedWorkspace,
	DashboardSidebarProject,
	DashboardSidebarWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import type { CleanView } from "../../hooks/useCleanView";
import { FleetPrioritySection } from "../FleetPrioritySection";
import { FleetQueueSection } from "../FleetQueueSection";
import { FleetCleanProject } from "./components/FleetCleanProject";

/**
 * The sidebar in clean mode: Priority, then only the sessions that wait on the user,
 * in one project, in every project, or in one list.
 */
export function FleetCleanList({
	view,
	pinnedWorkspaces,
	projects,
	folders,
	sessionWorkspaces,
	isHeld,
	onWorkspaceHover,
}: {
	view: CleanView;
	pinnedWorkspaces: DashboardSidebarPinnedWorkspace[];
	projects: DashboardSidebarProject[];
	/** Every project as it is now, for the rows' stages. */
	folders: DashboardSidebarProject[];
	sessionWorkspaces: DashboardSidebarWorkspace[];
	isHeld: boolean;
	onWorkspaceHover: (workspaceId: string) => void | Promise<void>;
}) {
	const sections = {
		pinnedWorkspaces,
		projects,
		folders,
		sessionWorkspaces,
		isHeld,
		onlyAsking: true,
		onWorkspaceHover,
	};
	return (
		<div data-fleet-clean={view.layout}>
			<FleetPrioritySection {...sections} />
			{view.layout === "list" && <FleetQueueSection {...sections} />}
			{view.listed.map((project) => (
				<FleetCleanProject
					key={project.id}
					project={project}
					isFlat={view.layout === "projects"}
					onWorkspaceHover={onWorkspaceHover}
				/>
			))}
			<p className="hidden px-4 py-2 text-[13px] text-muted-foreground only:block">
				Nothing is waiting on you.
			</p>
		</div>
	);
}
