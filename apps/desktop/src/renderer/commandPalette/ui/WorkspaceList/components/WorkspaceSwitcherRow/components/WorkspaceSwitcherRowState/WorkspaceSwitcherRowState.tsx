import { Check } from "lucide-react";
import { FleetStageIcon } from "renderer/routes/_authenticated/_dashboard/fleet/components/FleetStageIcon";
import { useRowStage } from "renderer/routes/_authenticated/_dashboard/fleet/hooks/useRowStage";
import { WorkspaceStateGlyph } from "renderer/routes/_authenticated/_dashboard/workspaces/components/WorkspaceStateGlyph";
import type { AccessibleV2Workspace } from "renderer/routes/_authenticated/_dashboard/workspaces/hooks/useAccessibleWorkspaces";
import { deriveBoardColumn } from "renderer/routes/_authenticated/_dashboard/workspaces/utils/deriveBoardColumn";
import { hasLiveWorkspaceState } from "renderer/routes/_authenticated/_dashboard/workspaces/utils/hasLiveWorkspaceState";
import { PRIcon } from "renderer/screens/main/components/PRIcon/PRIcon";

interface WorkspaceSwitcherRowStateProps {
	workspace: AccessibleV2Workspace;
	isCurrent: boolean;
}

export function WorkspaceSwitcherRowState({
	workspace,
	isCurrent,
}: WorkspaceSwitcherRowStateProps) {
	const stage = useRowStage(workspace);
	if (isCurrent) {
		return (
			<Check className="size-3.5 text-muted-foreground" strokeWidth={2.2} />
		);
	}
	const isAtRest =
		!hasLiveWorkspaceState(workspace) ||
		deriveBoardColumn(workspace) === "finished";
	if (stage && isAtRest) {
		return <FleetStageIcon stage={stage} className="text-[11px]" />;
	}
	if (hasLiveWorkspaceState(workspace)) {
		return <WorkspaceStateGlyph workspace={workspace} />;
	}
	if (workspace.pr) {
		return <PRIcon state={workspace.pr.state} className="size-3" />;
	}
	return <span className="size-1.5 rounded-full bg-muted-foreground/50" />;
}
