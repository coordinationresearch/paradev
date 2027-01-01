import { Trans, useLingui } from "@lingui/react/macro";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import { GitCompareArrows } from "lucide-react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChangesStats } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/components/ChangesStats";
import type { ChangesPillStats } from "renderer/routes/_authenticated/_dashboard/workspace/$workspaceId/utils/changesPillStats";
import { useChatPlace } from "../../utils/chatPlace";
import { keepsFocus } from "../../utils/swallowHeld";
import { FLEET_GLASS_CLASSNAME } from "../FleetChatBox";

/** The numbers give way where the row has no room for them, sooner with the agents there, and sooner still for the linked sessions' names. */
const STATS_CLASSNAME =
	"@max-[10rem]/over-box:hidden @max-[12rem]/over-box:[:not(:empty)+*>*>&]:hidden @max-[20rem]/over-box:[:has(+nav)_&]:hidden @max-[28rem]/over-box:[:not(:empty)+:has(+nav)_&]:hidden";

/** The workspace's changed lines, which open Changes: over the chat's message box, or in the top bar with no chat on screen. */
export function FleetChangesPill({
	workspaceId,
	stats,
	isOpen,
	onToggle,
	children,
}: {
	workspaceId: string;
	stats: ChangesPillStats;
	isOpen: boolean;
	onToggle: () => void;
	/** The top bar's pill. */
	children: ReactNode;
}) {
	const { t } = useLingui();
	const place = useChatPlace(workspaceId);
	if (!place) return children;
	return createPortal(
		<Tooltip disableHoverableContent>
			<TooltipTrigger asChild>
				<button
					type="button"
					data-chat-changes=""
					aria-label={t({ message: "Changes" })}
					aria-pressed={isOpen}
					className={cn(
						"relative flex h-7 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 font-medium text-xs outline-none after:absolute after:inset-0 after:rounded-full after:transition-colors hover:after:bg-foreground/8 focus-visible:ring-1 focus-visible:ring-ring aria-pressed:after:bg-foreground/12",
						FLEET_GLASS_CLASSNAME,
					)}
					{...keepsFocus}
					onClick={onToggle}
				>
					<GitCompareArrows className="size-3.5 shrink-0 text-muted-foreground" />
					<span className={cn("flex items-center gap-1", STATS_CLASSNAME)}>
						<ChangesStats stats={stats} />
					</span>
				</button>
			</TooltipTrigger>
			<TooltipContent side="top">
				<Trans>Changes</Trans>
			</TooltipContent>
		</Tooltip>,
		place.changes,
	);
}
