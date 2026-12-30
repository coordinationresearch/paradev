import { useHotkey } from "renderer/hotkeys";
import type {
	DashboardSidebarPinnedWorkspace,
	DashboardSidebarProject,
	DashboardSidebarWorkspace,
} from "renderer/routes/_authenticated/_dashboard/components/DashboardSidebar/types";
import type { CleanView } from "../../hooks/useCleanView";
import { useFleetSettings } from "../../utils/fleetSettings";
import { FleetPrioritySection } from "../FleetPrioritySection";
import { FleetQueueSection } from "../FleetQueueSection";
import { FleetCleanProject } from "./components/FleetCleanProject";

/**
 * The sidebar in clean mode: Priority, then every project or one list.
 * A project shows the sessions that wait on the user and the stages the user
 * opened with its counts, so no session is only hidden.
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
	const toggleWhole = useFleetSettings((state) => state.toggleCleanWhole);
	useHotkey("FLEET_CLEAN_REST", (event) => {
		if (!event.repeat) toggleWhole();
	});
	const sections = {
		pinnedWorkspaces,
		projects,
		folders,
		sessionWorkspaces,
		isHeld,
		cleanLayout: view.layout,
		onWorkspaceHover,
	};
	return (
		<div data-fleet-clean={view.layout}>
			<FleetPrioritySection {...sections} />
			{view.layout === "list" && <FleetQueueSection {...sections} />}
			{view.listed.map((listed) => (
				<FleetCleanProject
					key={listed.project.id}
					{...listed}
					onWorkspaceHover={onWorkspaceHover}
				/>
			))}
			<p className="hidden px-4 py-2 text-[13px] text-muted-foreground only:block">
				Nothing is waiting on you.
			</p>
		</div>
	);
}
