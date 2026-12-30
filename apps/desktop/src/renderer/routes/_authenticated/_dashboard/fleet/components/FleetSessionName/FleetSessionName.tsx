import { useQueryClient } from "@tanstack/react-query";
import { resolveProjectIconUrl } from "renderer/hooks/host-projects/resolveProjectIconUrl";
import { useHostProjects } from "renderer/hooks/host-projects/useHostProjects";
import {
	getTerminalAgentBindingsQueryKey,
	useTerminalAgentBindings,
} from "renderer/hooks/host-service/useTerminalAgentBindings";
import { useCloudWorkspaces } from "renderer/hooks/useCloudWorkspaces";
import { useWorkspace } from "renderer/routes/_authenticated/_dashboard/workspace/providers/WorkspaceProvider";
import { useOptimisticActions } from "renderer/routes/_authenticated/hooks/useOptimisticActions";
import { useStartingAgent } from "../../hooks/useStartingAgent";
import {
	useIsNamePlaceUnsure,
	useSessionHeadSlot,
	useSessionHeadTerminal,
} from "../FleetSessionHead";
import { FleetSessionNameField } from "./components/FleetSessionNameField";

/**
 * The open session's name in the bar with the Claude Code and Codex buttons;
 * a click renames it. It leads the bar in a pill of its
 * own, with the project's icon in place of its name. A session alone that
 * shows its chat has it at the chat's top instead.
 */
export function FleetSessionName() {
	const { workspace } = useWorkspace();
	const { workspaces: cloudWorkspaces } = useCloudWorkspaces();
	const { v2Workspaces } = useOptimisticActions();
	const { projects } = useHostProjects();
	const project = projects.find(
		({ projectKey }) => projectKey === workspace.projectId,
	);

	const headSlot = useSessionHeadSlot();
	const agents = useTerminalAgentBindings(workspace.id);
	const hasAnswered =
		useQueryClient().getQueryData(
			getTerminalAgentBindingsQueryKey(workspace.id),
		) !== undefined;
	const terminalId = useSessionHeadTerminal();
	const { agent: starting, isAskingHost } = useStartingAgent({
		workspaceId: workspace.id,
		terminalId,
		isUnreported: terminalId !== null && !agents.has(terminalId),
	});
	const known = starting
		? new Map([...agents, [starting.terminalId, starting] as const])
		: agents;
	const isPlaceUnsure = useIsNamePlaceUnsure(
		(hasAnswered || known.size > 0) && !isAskingHost ? known : undefined,
	);

	return (
		<FleetSessionNameField
			workspace={workspace}
			project={
				project
					? {
							name: project.name,
							iconUrl: resolveProjectIconUrl(project) ?? null,
							color: project.color ?? null,
						}
					: null
			}
			headSlot={headSlot}
			isPlaceUnsure={isPlaceUnsure}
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
