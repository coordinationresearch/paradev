import { cn } from "@superset/ui/utils";
import type { FleetAction } from "main/lib/fleet-actions";
import { type MouseEvent, useRef } from "react";
import { LuCheck } from "react-icons/lu";
import { keepsFocus } from "../../../../utils/swallowHeld";
import { useOpenAction } from "../../hooks/useOpenAction";
import { HeldKeyBox } from "../HeldKeyBox";
import { NameTooltip } from "../NameTooltip";

/** One item of the list. A press opens it, also when the user opened it before. */
export function OpenLine({
	action,
	markClassName,
	isAimed,
	onReturnFocus,
}: {
	action: FleetAction;
	/** The width of the row's key, so the names start where its "Open" does. */
	markClassName: string;
	isAimed: (event: MouseEvent) => boolean;
	onReturnFocus: () => void;
}) {
	const { isPending, onClick } = useOpenAction(action, isAimed);
	const nameRef = useRef<HTMLSpanElement>(null);
	const { id, label, isOpened, isDone } = action;
	const mark = isDone ? "Done" : isOpened ? "Opened" : null;
	return (
		<HeldKeyBox onReturnFocus={onReturnFocus}>
			<NameTooltip name={label} nameRef={nameRef}>
				<button
					type="button"
					data-fleet-action-line={id}
					aria-disabled={isPending}
					className={cn(
						"-outline-offset-2 flex h-7 w-full items-center gap-2 px-2 text-left text-foreground text-sm aria-disabled:opacity-50",
						isDone ? "opacity-50" : "hover:bg-muted",
					)}
					{...keepsFocus}
					onClick={onClick}
				>
					<span className={cn("flex shrink-0 justify-center", markClassName)}>
						{mark && (
							<LuCheck
								role="img"
								aria-label={mark}
								className="size-3.5 text-muted-foreground"
							/>
						)}
					</span>
					<span ref={nameRef} className="min-w-0 truncate">
						{label}
					</span>
				</button>
			</NameTooltip>
		</HeldKeyBox>
	);
}
