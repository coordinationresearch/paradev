import { type ReactNode, useEffect } from "react";
import type { AgentTree } from "../../utils/agentTree";
import { AgentsPillView } from "./components/AgentsPillView";

/** The top bar's count of agents this workspace started, which opens their list. */
export function FleetAgentsPill({
	tree,
	subagentCount,
	hasFinished,
	isOpen,
	onOpenChange,
	children,
}: {
	tree: AgentTree;
	/** Subagents running in this workspace. */
	subagentCount: number;
	hasFinished: boolean;
	isOpen: boolean;
	onOpenChange: (isOpen: boolean) => void;
	/** The list. */
	children: ReactNode;
}) {
	const count = tree.started + subagentCount;
	const hasRows = count > 0 || hasFinished || tree.startedRows.length > 0;
	const open = isOpen && hasRows;
	useEffect(() => {
		if (isOpen && !hasRows) onOpenChange(false);
	}, [isOpen, hasRows, onOpenChange]);
	if (count === 0 && !open) return null;
	return (
		<AgentsPillView count={count} isOpen={open} onOpenChange={onOpenChange}>
			{children}
		</AgentsPillView>
	);
}
