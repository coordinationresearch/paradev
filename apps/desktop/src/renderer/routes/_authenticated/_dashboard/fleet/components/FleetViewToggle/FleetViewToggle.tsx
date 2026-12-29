import { Trans, useLingui } from "@lingui/react/macro";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import { useTerminalAgentBinding } from "renderer/hooks/host-service/useTerminalAgentBindings";
import { useHotkeyDisplay } from "renderer/hotkeys";
import {
	hasChatView,
	shownIn,
	terminalView,
	useIsChatView,
} from "../../utils/terminalView";

/** Shows every session's agent as its own terminal, or as a chat. The agents run on either way. */
export function FleetViewToggle({
	workspaceId,
	terminalId,
	paneId,
}: {
	workspaceId: string;
	terminalId: string;
	paneId: string;
}) {
	const { t } = useLingui();
	const agent = useTerminalAgentBinding(workspaceId, terminalId);
	const isChat = useIsChatView(shownIn(paneId, terminalId));
	const keys = useHotkeyDisplay("TOGGLE_TERMINAL_CHAT").text;
	if (!hasChatView(agent)) return null;

	const choice = (label: ReactNode, choosesChat: boolean) => (
		<button
			type="button"
			aria-pressed={isChat === choosesChat}
			onClick={() => terminalView.choose(choosesChat)}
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
