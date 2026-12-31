import { Trans, useLingui } from "@lingui/react/macro";
import {
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuSeparator,
} from "@superset/ui/dropdown-menu";
import { Check, type LucideIcon, MessageSquare, Terminal } from "lucide-react";
import type { ReactNode } from "react";
import { HotkeyMenuShortcut } from "renderer/components/HotkeyMenuShortcut";
import { useTerminalAgentBinding } from "renderer/hooks/host-service/useTerminalAgentBindings";
import {
	hasChatView,
	shownIn,
	terminalView,
	useIsChatView,
} from "../../utils/terminalView";

/**
 * Shows every session's agent as a chat, or as its own terminal. The agents run
 * on either way. The shortcut is on the view it switches to.
 */
export function FleetViewItems({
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
	if (!hasChatView(agent)) return null;

	const choice = (label: ReactNode, Icon: LucideIcon, choosesChat: boolean) => {
		const isShown = isChat === choosesChat;
		return (
			<DropdownMenuItem
				role="menuitemradio"
				aria-checked={isShown}
				onSelect={() => terminalView.choose(choosesChat)}
			>
				<Icon className="size-4" />
				{label}
				{isShown ? (
					<Check className="ml-auto size-4 text-foreground" />
				) : (
					<HotkeyMenuShortcut hotkeyId="TOGGLE_TERMINAL_CHAT" />
				)}
			</DropdownMenuItem>
		);
	};
	return (
		<>
			<DropdownMenuGroup aria-label={t({ message: "Session view" })}>
				{choice(<Trans>Chat</Trans>, MessageSquare, true)}
				{choice(<Trans>CLI</Trans>, Terminal, false)}
			</DropdownMenuGroup>
			<DropdownMenuSeparator />
		</>
	);
}
