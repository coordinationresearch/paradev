import { Kbd } from "@superset/ui/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import type { FleetAction } from "main/lib/fleet-actions";
import type { MouseEvent } from "react";
import { keepsFocus } from "../../../../utils/swallowHeld";
import { useOpenAction } from "../../hooks/useOpenAction";
import { HeldKeyBox } from "../HeldKeyBox";

/** Opens the next item, as the launcher's ⌃⌥O does. */
export function OpenNext({
	action,
	count,
	isBesideAnswer,
	hasKey,
	isAimed,
	onReturnFocus,
}: {
	action: FleetAction;
	/** How many items aren't done. */
	count: number;
	isBesideAnswer: boolean;
	hasKey: boolean;
	isAimed: (event: MouseEvent) => boolean;
	onReturnFocus: () => void;
}) {
	const { isPending, onClick } = useOpenAction(action, isAimed);
	return (
		<HeldKeyBox className="min-w-0 flex-1" onReturnFocus={onReturnFocus}>
			<Tooltip>
				<TooltipTrigger asChild>
					<button
						type="button"
						data-fleet-action=""
						aria-keyshortcuts={hasKey ? "Control+Alt+O" : undefined}
						// A disabled button would let a second click take the terminal's focus.
						aria-disabled={isPending}
						className="-outline-offset-2 flex h-7 w-full items-center gap-2 px-2 text-left text-foreground text-sm hover:bg-muted aria-disabled:opacity-50"
						{...keepsFocus}
						onClick={onClick}
					>
						{hasKey && (
							<Kbd className="min-w-9 shrink-0 bg-primary text-primary-foreground">
								⌃⌥O
							</Kbd>
						)}
						<span className="shrink-0 font-medium">
							{count > 1 ? `Open ${count}` : "Open"}
						</span>
						<span
							className={cn(
								"min-w-0 flex-1 truncate",
								isBesideAnswer && "@max-[70rem]/strip:sr-only",
							)}
						>
							{action.label}
						</span>
					</button>
				</TooltipTrigger>
				<TooltipContent
					side="top"
					align="start"
					className="max-w-md whitespace-pre-wrap"
				>
					{action.label}
				</TooltipContent>
			</Tooltip>
		</HeldKeyBox>
	);
}
