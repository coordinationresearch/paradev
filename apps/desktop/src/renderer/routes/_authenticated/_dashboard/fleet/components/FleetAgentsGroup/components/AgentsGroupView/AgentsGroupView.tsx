import { Trans } from "@lingui/react/macro";
import type { ComponentProps, ReactNode } from "react";
import { MenuGroup } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/components/WorkspaceActivityMenu/components/MenuGroup";
import type { AgentWork } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/utils/collectAgentWork";
import {
	type AgentTree,
	type AgentTreeRow,
	shortAgentTree,
} from "../../../../utils/agentTree";
import { FleetAgentTree } from "../../../FleetAgentTree";

const ROWS_FROM_ELSEWHERE = 6;

export function AgentsGroupView({
	tree,
	hostId,
	now,
	subagents,
	renderSubagent,
	collapse,
	onOpen,
	onShowAll,
	children,
}: {
	tree: AgentTree;
	hostId: string;
	now: number;
	subagents: readonly AgentWork[];
	renderSubagent: (work: AgentWork, inTree: boolean) => ReactNode;
	collapse?: ComponentProps<typeof MenuGroup>["collapse"];
	onOpen: (row: AgentTreeRow) => void;
	onShowAll: () => void;
	children?: ReactNode;
}) {
	const count = tree.started + subagents.length;
	const short = shortAgentTree(
		{ ...tree, rows: tree.startedRows },
		ROWS_FROM_ELSEWHERE,
	);
	const hasTree = short.rows.length > 0;
	if (!hasTree && subagents.length === 0 && !collapse) return null;

	const inTree = new Set(short.rows.map(({ key }) => key));
	const work = new Map(
		subagents.map((item) => [`${hostId}:${item.key}`, item]),
	);
	const loose = [...work].filter(([key]) => !inTree.has(key));
	return (
		<MenuGroup
			title={<Trans>Agents</Trans>}
			count={count}
			collapse={collapse}
			pinned={
				<>
					{hasTree && (
						<FleetAgentTree
							tree={short}
							hostId={hostId}
							now={now}
							onOpen={onOpen}
							onShowAll={onShowAll}
							renderRow={(row) => {
								const item = work.get(row.key);
								return item && renderSubagent(item, true);
							}}
						/>
					)}
					{loose.map(([, item]) => renderSubagent(item, false))}
				</>
			}
		>
			{children}
		</MenuGroup>
	);
}
