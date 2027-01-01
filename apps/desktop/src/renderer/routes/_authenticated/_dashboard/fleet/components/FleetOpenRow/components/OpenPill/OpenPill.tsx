import { formatNumber } from "@superset/i18n/format";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import type { FleetAction } from "main/lib/fleet-actions";
import type { MouseEvent } from "react";
import { keepsFocus } from "../../../../utils/swallowHeld";
import { FLEET_GLASS_CLASSNAME } from "../../../FleetChatBox";
import { FleetKeys } from "../../../FleetKeys";
import { useOpenAction } from "../../hooks/useOpenAction";
import { HeldKeyBox } from "../HeldKeyBox";
import { ItemMark } from "../ItemMark";

/**
 * The way back to what isn't a card now, beside the linked sessions over the
 * chat's message box. It opens the item, and lists them when there are several.
 */
export function OpenPill({
	action,
	count,
	hasKey,
	open,
	listId,
	isAimed,
	onList,
	onReturnFocus,
}: {
	action: FleetAction;
	/** How many items aren't done. */
	count: number;
	/** ⌃⌥O opens this one. */
	hasKey: boolean;
	/** What is over the pill. */
	open: "list" | "words" | null;
	listId: string;
	isAimed: (event: MouseEvent) => boolean;
	onList: () => void;
	onReturnFocus: () => void;
}) {
	const { isPending, onClick } = useOpenAction(action, isAimed);
	const hasList = count > 1;
	return (
		<HeldKeyBox className="flex min-w-0" onReturnFocus={onReturnFocus}>
			<Tooltip>
				<TooltipTrigger asChild>
					<button
						type="button"
						data-fleet-action=""
						aria-keyshortcuts={hasKey ? "Control+Alt+O" : undefined}
						aria-expanded={hasList ? open === "list" : undefined}
						aria-controls={open === "list" ? listId : undefined}
						// A disabled button would let a second click take the message box's focus.
						aria-disabled={isPending}
						className={cn(
							"relative flex h-7 min-w-0 cursor-pointer items-center gap-1.5 rounded-full pr-3 pl-[5px] text-xs outline-none after:absolute after:inset-0 after:rounded-full after:transition-colors hover:after:bg-foreground/8 focus-visible:ring-1 focus-visible:ring-ring aria-disabled:opacity-50 aria-expanded:after:bg-foreground/12",
							FLEET_GLASS_CLASSNAME,
						)}
						{...keepsFocus}
						onClick={(event) => {
							if (!hasList) onClick(event);
							else if (isAimed(event)) onList();
						}}
					>
						<ItemMark kind={action.kind} />
						<span className="min-w-0 truncate font-medium">{action.label}</span>
						{hasList && (
							<span className="shrink-0 text-muted-foreground tabular-nums">
								+{formatNumber(count - 1)}
							</span>
						)}
					</button>
				</TooltipTrigger>
				{/* It would be over what is open. */}
				{!open && (
					<TooltipContent
						side="top"
						align="start"
						className="max-w-md whitespace-pre-wrap"
					>
						{action.label}
						{hasKey && <FleetKeys keys="⌃⌥O" className="ml-2 align-middle" />}
					</TooltipContent>
				)}
			</Tooltip>
		</HeldKeyBox>
	);
}
