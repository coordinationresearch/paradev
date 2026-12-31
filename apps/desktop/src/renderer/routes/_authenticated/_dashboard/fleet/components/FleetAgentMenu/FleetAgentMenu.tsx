import { useLingui } from "@lingui/react/macro";
import { Popover, PopoverContent, PopoverTrigger } from "@superset/ui/popover";
import { cn } from "@superset/ui/utils";
import type { KeyboardEvent, ReactNode, SyntheticEvent } from "react";
import { useWorkspaceHostUrl } from "renderer/hooks/host-service/useWorkspaceHostUrl";
import { MENU_PANEL_CLASS } from "renderer/routes/_authenticated/components/AgentComposer/constants";
import { useAccountUsage } from "../../../workspace/$workspaceId/hooks/usePaneRegistry/hooks/useAccountUsage";
import { useAgentSettings } from "../../hooks/useAgentSettings";
import { useShownSettings } from "../../hooks/useShownSettings";
import { focusNext, plainArrow } from "../../utils/arrowKeys";
import { FLEET_CHAT_MARK_CLASSNAME } from "../FleetChatBox";
import { AgentMenuPanel } from "./components/AgentMenuPanel";

interface FleetAgentMenuProps {
	workspaceId: string;
	terminalId: string;
	terminalInstanceId: string;
	agent: { agentId: "claude" | "codex"; agentSessionId?: string };
	/** As for a message the user sends. */
	said: readonly string[];
	isLeft: boolean;
	isAsking: boolean;
	isWorking: boolean;
	onShowTerminal: () => void;
	onCompact: () => void;
}

/** The menu is drawn elsewhere, but its presses would still reach the chat behind the icon. */
const keep = (event: SyntheticEvent) => event.stopPropagation();

function OpenPanel({
	workspaceId,
	terminalId,
	terminalInstanceId,
	agent,
	said,
	isLeft,
	isAsking,
	isWorking,
	onShowTerminal,
	onCompact,
}: FleetAgentMenuProps) {
	const { settings, changing, change } = useAgentSettings({
		workspaceId,
		terminalId,
		terminalInstanceId,
		agent,
		said,
		isLeft,
		onShowTerminal,
	});
	const { account, state, status } = useAccountUsage(workspaceId, terminalId);
	return (
		<AgentMenuPanel
			agentId={agent.agentId}
			settings={settings}
			isAsking={isAsking}
			isWorking={isWorking}
			changing={changing}
			limits={account?.windows ?? settings?.limits ?? []}
			isReadingLimits={state === "loading"}
			limitsNote={status}
			onChange={change}
			onCompact={onCompact}
		/>
	);
}

/** The agent's circle beside the chat's box, as the app's Agent button is. It opens the agent's model, permissions, context and limits. */
export function FleetAgentMenu({
	isOpen,
	onOpenChange,
	onFocusInput,
	children,
	...props
}: FleetAgentMenuProps & {
	isOpen: boolean;
	onOpenChange: (isOpen: boolean) => void;
	onFocusInput: () => void;
	/** The mark. */
	children: ReactNode;
}) {
	const { t } = useLingui();
	const label = t({ message: "Model, permissions and usage" });
	const { workspaceId, terminalId, agent } = props;
	// Read with the chat, so the menu opens with something to show.
	useShownSettings({
		hostUrl: useWorkspaceHostUrl(workspaceId),
		workspaceId,
		terminalId,
		agentId: agent.agentId,
		isLive: false,
	});
	/** The arrows walk the menu, and → at its right edge goes back to the text. */
	const onKeyDown = (event: KeyboardEvent) => {
		event.stopPropagation();
		const arrow = plainArrow(event);
		if (!arrow) return;
		event.preventDefault();
		if (focusNext(event.currentTarget, arrow)) return;
		if (arrow === "right" && !event.repeat) onOpenChange(false);
	};
	return (
		<Popover open={isOpen} onOpenChange={onOpenChange}>
			<PopoverTrigger asChild>
				<button
					type="button"
					aria-label={label}
					title={label}
					data-fleet-agent-menu=""
					className={FLEET_CHAT_MARK_CLASSNAME}
				>
					{children}
				</button>
			</PopoverTrigger>
			<PopoverContent
				side="top"
				align="start"
				sideOffset={8}
				collisionPadding={8}
				className={cn(
					"max-h-(--radix-popover-content-available-height) w-80 max-w-[calc(100vw-16px)] overflow-y-auto p-0",
					MENU_PANEL_CLASS,
				)}
				// The chat's box takes the keyboard back after a click, unless a menu has it.
				onOpenAutoFocus={(event) => {
					event.preventDefault();
					const panel = event.currentTarget as HTMLElement;
					panel.focus();
					focusNext(panel, "down");
				}}
				onCloseAutoFocus={(event) => {
					event.preventDefault();
					onFocusInput();
				}}
				onKeyDown={onKeyDown}
				onClick={keep}
				onPointerDown={keep}
				onFocus={keep}
			>
				<OpenPanel
					{...props}
					onCompact={() => {
						onOpenChange(false);
						props.onCompact();
					}}
				/>
			</PopoverContent>
		</Popover>
	);
}
