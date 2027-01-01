import type { ComponentProps, ReactNode } from "react";
import { useNow } from "renderer/hooks/useNow";
import type { MenuGroup } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/components/WorkspaceActivityMenu/components/MenuGroup";
import { useRightPaneLinkTarget } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/providers/RightPaneLinkTargetProvider";
import type { PaneTarget } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/types";
import type { AgentWork } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/utils/collectAgentWork";
import { openAgentsPaneInStore } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/utils/openAgentsPaneInStore";
import { openUrlInRightPane } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/utils/openUrlInRightPane";
import { useOpenAgentRow } from "../../hooks/useOpenAgentRow";
import { type AgentTree, hasRunningClock } from "../../utils/agentTree";
import { AgentsGroupView } from "./components/AgentsGroupView";

/** The activity panel's agents: this workspace's subagents, inside the wave they belong to. */
export function FleetAgentsGroup({
	tree,
	hostId,
	store,
	subagents,
	renderSubagent,
	collapse,
	onLeave,
	children,
}: {
	tree: AgentTree;
	hostId: string;
	/** Takes the panes while the right sidebar is off. */
	store: PaneTarget["store"];
	subagents: readonly AgentWork[];
	renderSubagent: (work: AgentWork, inTree: boolean) => ReactNode;
	collapse?: ComponentProps<typeof MenuGroup>["collapse"];
	/** Called when a press opens something elsewhere. */
	onLeave?: () => void;
	/** The finished subagents. */
	children?: ReactNode;
}) {
	const now = useNow(1000, hasRunningClock(tree)).getTime();
	const target = useRightPaneLinkTarget() ?? { store, reveal: () => {} };
	const showPane = (key?: string) => {
		onLeave?.();
		target.reveal();
		openAgentsPaneInStore(target.store, key);
	};
	const open = useOpenAgentRow({
		onOpenPane: showPane,
		onOpenLink: (url) => {
			onLeave?.();
			target.reveal();
			openUrlInRightPane(target.store, url);
		},
	});

	return (
		<AgentsGroupView
			tree={tree}
			hostId={hostId}
			now={now}
			subagents={subagents}
			renderSubagent={renderSubagent}
			collapse={collapse}
			onOpen={open}
			onShowAll={() => showPane()}
		>
			{children}
		</AgentsGroupView>
	);
}
