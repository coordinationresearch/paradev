import { type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useAgentsPlace } from "../../utils/agentsPlace";
import { type AgentTree, runningSince } from "../../utils/agentTree";
import { AgentsPillView } from "./components/AgentsPillView";
import { ChatAgentsPillView } from "./components/ChatAgentsPillView";

/** The count of agents this workspace started, which opens their list: over the chat's message box, or in the top bar with no chat on screen. */
export function FleetAgentsPill({
	workspaceId,
	tree,
	subagents,
	hasFinished,
	isOpen,
	onOpenChange,
	children,
}: {
	workspaceId: string;
	tree: AgentTree;
	/** Running in this workspace. */
	subagents: readonly { startedAtMs: number }[];
	hasFinished: boolean;
	isOpen: boolean;
	onOpenChange: (isOpen: boolean) => void;
	/** The list. */
	children: ReactNode;
}) {
	const place = useAgentsPlace(workspaceId);
	const count = tree.started + subagents.length;
	const hasRows = count > 0 || hasFinished || tree.startedRows.length > 0;
	const element = place?.element ?? null;
	const [openIn, setOpenIn] = useState<{ element: HTMLElement | null } | null>(
		null,
	);
	if (isOpen !== (openIn !== null)) setOpenIn(isOpen ? { element } : null);
	// A list that moved with the count would take the keyboard from the pane the user went to.
	const hasMoved = openIn !== null && openIn.element !== element;
	const open = isOpen && hasRows && !hasMoved;
	useEffect(() => {
		if (isOpen && !open) onOpenChange(false);
	}, [isOpen, open, onOpenChange]);
	if (count === 0 && !open) return null;
	if (place) {
		return createPortal(
			<ChatAgentsPillView
				agents={{ count, since: runningSince(tree, subagents) }}
				isOpen={open}
				onOpenChange={onOpenChange}
				onFocusBox={place.focusBox}
			>
				{children}
			</ChatAgentsPillView>,
			place.element,
		);
	}
	return (
		<AgentsPillView count={count} isOpen={open} onOpenChange={onOpenChange}>
			{children}
		</AgentsPillView>
	);
}
