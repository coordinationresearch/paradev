import { type ComponentProps, type RefObject, useState } from "react";
import { getWorkspaceDisplayName } from "renderer/utils/getWorkspaceDisplayName";
import { editableName } from "../../../../fleet/utils/sessionRename";
import { useWorkspace } from "../../../providers/WorkspaceProvider";
import { WorkspaceEmptyState } from "../WorkspaceEmptyState";
import { WorkspaceRestoringState } from "../WorkspaceRestoringState";
import { WorkspaceWaitingState } from "../WorkspaceWaitingState";
import { useRestoreSessions } from "./hooks/useRestoreSessions";

interface WorkspaceNothingOpenProps
	extends Omit<ComponentProps<typeof WorkspaceEmptyState>, "restore"> {
	/** Closing the last tab, of any kind, must not start an older agent. */
	hadTab: RefObject<boolean>;
}

/** Fleet: a workspace with no tab brings back the agent that died under it. */
export function WorkspaceNothingOpen({
	hadTab,
	...props
}: WorkspaceNothingOpenProps) {
	const { workspace } = useWorkspace();
	const [autoResume] = useState(() => !hadTab.current);
	const { isLooking, restoring, sessions, restore } = useRestoreSessions(
		workspace.id,
		{ autoResume },
	);

	if (isLooking) return <WorkspaceWaitingState />;
	if (restoring) {
		return (
			<WorkspaceRestoringState
				name={editableName(getWorkspaceDisplayName(workspace))}
				agent={{ label: restoring.agentLabel }}
			/>
		);
	}
	return (
		<WorkspaceEmptyState
			{...props}
			restore={{
				sessions,
				onRestore: (session) => void restore(session),
			}}
		/>
	);
}
