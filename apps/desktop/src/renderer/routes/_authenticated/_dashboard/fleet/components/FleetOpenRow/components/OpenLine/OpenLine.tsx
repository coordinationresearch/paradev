import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import type { FleetAction } from "main/lib/fleet-actions";
import type { MouseEvent } from "react";
import { LuCheck } from "react-icons/lu";
import { keepsFocus } from "../../../../utils/swallowHeld";
import { useOpenAction } from "../../hooks/useOpenAction";
import { HeldKeyBox } from "../HeldKeyBox";

/** One item of the list. A press opens it, also when the user opened it before. */
export function OpenLine({
	action,
	isAimed,
	onReturnFocus,
}: {
	action: FleetAction;
	isAimed: (event: MouseEvent) => boolean;
	onReturnFocus: () => void;
}) {
	const { isPending, onClick } = useOpenAction(action, isAimed);
	const { id, label, isOpened, isDone } = action;
	const mark = isDone ? "Done" : isOpened ? "Opened" : null;
	return (
		<HeldKeyBox onReturnFocus={onReturnFocus}>
			<Tooltip>
				<TooltipTrigger asChild>
					<button
						type="button"
						data-fleet-action-line={id}
						aria-disabled={isPending}
						className={cn(
							"-outline-offset-2 flex h-7 w-full items-center gap-2 px-2 text-left text-foreground text-sm hover:bg-muted aria-disabled:opacity-50",
							isDone && "opacity-50",
						)}
						{...keepsFocus}
						onClick={onClick}
					>
						<span className="min-w-0 truncate">{label}</span>
						{mark && (
							<LuCheck
								role="img"
								aria-label={mark}
								className="size-3.5 shrink-0 text-muted-foreground"
							/>
						)}
					</button>
				</TooltipTrigger>
				<TooltipContent
					side="top"
					align="start"
					className="max-w-md whitespace-pre-wrap"
				>
					{label}
				</TooltipContent>
			</Tooltip>
		</HeldKeyBox>
	);
}
