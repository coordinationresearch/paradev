import { Trans, useLingui } from "@lingui/react/macro";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import { useTerminalAgentBinding } from "renderer/hooks/host-service/useTerminalAgentBindings";
import { useHotkeyDisplay } from "renderer/hotkeys";
import {
	hasChatView,
	terminalView,
	useIsChatView,
} from "../../utils/terminalView";

/** Shows the terminal's agent as its own terminal or as a chat. The agent runs on either way. */
export function FleetViewToggle({
	workspaceId,
	terminalId,
}: {
	workspaceId: string;
	terminalId: string;
}) {
	const { t } = useLingui();
	const agent = useTerminalAgentBinding(workspaceId, terminalId);
	const isChat = useIsChatView(terminalId);
	const keys = useHotkeyDisplay("TOGGLE_TERMINAL_CHAT").text;
	if (!hasChatView(agent)) return null;

	const choice = (label: ReactNode, choosesChat: boolean) => (
		<button
			type="button"
			aria-pressed={isChat === choosesChat}
			onClick={() => terminalView.setChat(terminalId, choosesChat)}
			className={cn(
				"rounded px-1.5 py-0.5 font-medium text-[10px] uppercase tracking-wide transition-colors",
				isChat === choosesChat
					? "bg-secondary text-foreground"
					: "text-muted-foreground/60 hover:text-foreground",
			)}
		>
			{label}
		</button>
	);
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<fieldset
					aria-label={t({ message: "Session view" })}
					className="flex items-center gap-px"
				>
					{choice(<Trans>CLI</Trans>, false)}
					{choice(<Trans>Chat</Trans>, true)}
				</fieldset>
			</TooltipTrigger>
			<TooltipContent side="bottom">
				<Trans>Switch view ({keys})</Trans>
			</TooltipContent>
		</Tooltip>
	);
}
