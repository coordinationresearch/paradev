import { useCloudWorkspaces } from "renderer/hooks/useCloudWorkspaces";
import { useWorkspace } from "renderer/routes/_authenticated/_dashboard/workspace/providers/WorkspaceProvider";
import { useOptimisticActions } from "renderer/routes/_authenticated/hooks/useOptimisticActions";
import { useFleetProjectName } from "../../hooks/useFleetProjectName";
import { FleetSessionNameField } from "./components/FleetSessionNameField";

/**
 * The open session's name in the bar with the Claude Code and Codex buttons;
 * a click renames it. It leads the bar, before the settings
 * gear.
 */
export function FleetSessionName() {
	const { workspace } = useWorkspace();
	const { workspaces: cloudWorkspaces } = useCloudWorkspaces();
	const { v2Workspaces } = useOptimisticActions();
	const projectName = useFleetProjectName(workspace.projectId);

	return (
		<FleetSessionNameField
			workspace={workspace}
			projectName={projectName}
			// Null when it couldn't start (its Mac is offline); a toast says so.
			onRename={(next) =>
				v2Workspaces.renameWorkspace(workspace.id, next, {
					cloud:
						cloudWorkspaces?.some((row) => row.id === workspace.id) ?? false,
				}) !== null
			}
		/>
	);
}
