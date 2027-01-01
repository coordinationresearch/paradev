import { TerminalConnectionIndicator } from "./components/TerminalConnectionIndicator";
import { TerminalPageWatchChip } from "./components/TerminalPageWatchChip";

interface TerminalPaneHeaderExtrasProps {
	workspaceId: string;
	terminalId: string;
	terminalInstanceId: string;
	onNewShell: () => Promise<void>;
}

export function TerminalPaneHeaderExtras({
	workspaceId,
	terminalId,
	terminalInstanceId,
	onNewShell,
}: TerminalPaneHeaderExtrasProps) {
	return (
		<div className="flex items-center gap-1">
			{/* Fleet: FleetAgentsPill lists the subagents, so upstream's menu is gone. */}
			<TerminalConnectionIndicator
				terminalId={terminalId}
				terminalInstanceId={terminalInstanceId}
				onNewShell={onNewShell}
			/>
			<TerminalPageWatchChip
				workspaceId={workspaceId}
				terminalId={terminalId}
			/>
		</div>
	);
}
