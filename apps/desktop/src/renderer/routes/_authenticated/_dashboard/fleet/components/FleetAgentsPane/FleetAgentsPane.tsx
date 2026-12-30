import { useEffect, useState } from "react";
import { useNow } from "renderer/hooks/useNow";
import { useWorkspace } from "renderer/routes/_authenticated/_dashboard/workspace/providers/WorkspaceProvider";
import { useAgentTree } from "../../hooks/useAgentTree";
import { useOpenAgentRow } from "../../hooks/useOpenAgentRow";
import { type AgentTreeRow, hasRunningClock } from "../../utils/agentTree";
import { AgentDetail } from "./components/AgentDetail";
import { AgentsPaneLayout } from "./components/AgentsPaneLayout";

type Picked = { row: AgentTreeRow; parent?: AgentTreeRow };

export function FleetAgentsPane({
	selectedKey,
	onSelect,
	onOpenLink,
}: {
	selectedKey?: string;
	onSelect: (key: string) => void;
	onOpenLink: (url: string) => void;
}) {
	const { workspace } = useWorkspace();
	const tree = useAgentTree(workspace.id);
	const open = useOpenAgentRow({ onOpenLink, onOpenPane: onSelect });

	const row = tree.rows.find(({ key }) => key === selectedKey);
	const parent = tree.rows.find(({ key }) => key === row?.parentKey);
	// A subagent's row goes when it finishes. Its transcript stays open. An agent's
	// row also goes when it moves, and its old terminal must not take a reply.
	const [last, setLast] = useState<Picked>();
	useEffect(() => {
		if (row) setLast(row.kind === "subagent" ? { row, parent } : undefined);
	}, [row, parent]);
	const picked = row
		? { row, parent }
		: last?.row.key === selectedKey
			? last
			: undefined;
	const now = useNow(
		1000,
		hasRunningClock(tree) || (row !== undefined && row.endedAtMs === undefined),
	).getTime();

	return (
		<AgentsPaneLayout
			tree={tree}
			hostId={workspace.hostId}
			now={now}
			selectedKey={selectedKey}
			onOpen={open}
		>
			{picked && (
				<AgentDetail
					key={picked.row.key}
					row={picked.row}
					parent={picked.parent}
					now={now}
					onOpenParent={() => picked.parent && open(picked.parent)}
				/>
			)}
		</AgentsPaneLayout>
	);
}
