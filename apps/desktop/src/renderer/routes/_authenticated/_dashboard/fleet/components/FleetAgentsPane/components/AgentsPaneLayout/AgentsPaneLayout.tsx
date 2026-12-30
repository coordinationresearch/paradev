import { Trans } from "@lingui/react/macro";
import type { ReactNode } from "react";
import type { AgentTree, AgentTreeRow } from "../../../../utils/agentTree";
import { FleetAgentTree } from "../../../FleetAgentTree";
import { AgentNote } from "../AgentNote";

export function AgentsPaneLayout({
	tree,
	hostId,
	now,
	selectedKey,
	onOpen,
	children,
}: {
	tree: AgentTree;
	hostId: string;
	now: number;
	selectedKey?: string;
	onOpen: (row: AgentTreeRow) => void;
	/** The agent that is open. */
	children?: ReactNode;
}) {
	if (tree.rows.length === 0 && !children) {
		return (
			<AgentNote>
				<Trans>
					No agents yet. Agents started here, and any they start on other Macs,
					show up in this list.
				</Trans>
			</AgentNote>
		);
	}
	return (
		<div className="flex min-h-0 min-w-0 flex-1 flex-col">
			<div className="max-h-[40%] shrink-0 overflow-y-auto border-b p-1">
				<FleetAgentTree
					tree={tree}
					hostId={hostId}
					now={now}
					selectedKey={selectedKey}
					onOpen={onOpen}
				/>
			</div>
			{children ?? (
				<AgentNote>
					<Trans>Pick an agent to read along or reply.</Trans>
				</AgentNote>
			)}
		</div>
	);
}
