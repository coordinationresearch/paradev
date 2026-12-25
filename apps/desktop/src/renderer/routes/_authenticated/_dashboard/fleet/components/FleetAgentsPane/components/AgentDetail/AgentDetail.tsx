import { Trans } from "@lingui/react/macro";
import type { AgentIdentityId } from "@superset/shared/agent-catalog";
import { Button } from "@superset/ui/button";
import type { ReactNode } from "react";
import { SubagentPane } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/hooks/usePaneRegistry/components/SubagentPane";
import { useRemoteHostStatus } from "renderer/routes/_authenticated/_dashboard/workspace/hooks/useRemoteHostStatus";
import { WorkspaceProvider } from "renderer/routes/_authenticated/_dashboard/workspace/providers/WorkspaceProvider";
import { useHostWorkspaces } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { useGoToAgent } from "../../../../hooks/useOpenAgentRow";
import type { AgentTreeRow } from "../../../../utils/agentTree";
import { TileTerminal } from "../../../FleetTile/components/TileTerminal";
import { AgentHeader } from "../AgentHeader";
import { AgentNote } from "../AgentNote";

export function AgentDetail({
	row,
	parent,
	now,
	onOpenParent,
}: {
	row: AgentTreeRow;
	parent?: AgentTreeRow;
	now: number;
	onOpenParent: () => void;
}) {
	const goTo = useGoToAgent();
	const { workspaces } = useHostWorkspaces();
	const workspace = workspaces.find(({ id }) => id === row.workspaceId);
	const host = useRemoteHostStatus(workspace ?? null);
	const { hostName, terminalId, subagentId } = row;

	const withHeader = (body: ReactNode, canGoTo = true) => (
		<div className="flex min-h-0 min-w-0 flex-1 flex-col">
			<AgentHeader
				row={row}
				now={now}
				onGoTo={canGoTo ? () => goTo(row) : undefined}
			/>
			{body}
		</div>
	);

	if (!row.reachable) {
		return withHeader(
			<AgentNote>
				<Trans>{hostName} is offline. This agent shows when it's back.</Trans>
			</AgentNote>,
			false,
		);
	}
	const finished = row.archived || (row.kind === "agent" && row.endedAtMs);
	if (!workspace || !terminalId || finished) {
		return withHeader(
			<AgentNote>
				<Trans>This agent has finished.</Trans>
			</AgentNote>,
			workspace !== undefined && !row.archived,
		);
	}
	if (host.status === "incompatible") {
		return withHeader(
			<AgentNote>
				<Trans>{hostName} needs an update before its agents show here.</Trans>
			</AgentNote>,
			false,
		);
	}
	if (row.chatSessionId) {
		return withHeader(
			<AgentNote
				action={
					<Button size="sm" variant="outline" onClick={() => goTo(row)}>
						<Trans>Go to its chat</Trans>
					</Button>
				}
			>
				<Trans>This agent runs in a chat. Read and reply to it there.</Trans>
			</AgentNote>,
		);
	}
	if (row.kind === "subagent" && subagentId) {
		return (
			<WorkspaceProvider workspace={workspace}>
				<SubagentPane
					data={{
						terminalId,
						subagentId,
						agentId: (parent?.engine ?? "claude") as AgentIdentityId,
						agentType: row.name || undefined,
					}}
					onOpenParent={onOpenParent}
				/>
			</WorkspaceProvider>
		);
	}
	return withHeader(
		<div className="min-h-0 flex-1">
			<WorkspaceProvider workspace={workspace}>
				<TileTerminal workspaceId={workspace.id} terminalId={terminalId} />
			</WorkspaceProvider>
		</div>,
	);
}
