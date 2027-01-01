import { cn } from "@superset/ui/utils";
import type { FleetAction } from "main/lib/fleet-actions";
import { type MouseEvent, useRef } from "react";
import { LuCheck } from "react-icons/lu";
import { keepsFocus } from "../../../../utils/swallowHeld";
import { useOpenAction } from "../../hooks/useOpenAction";
import { HeldKeyBox } from "../HeldKeyBox";
import { ItemMark } from "../ItemMark";
import { NameTooltip } from "../NameTooltip";

/** One item of the list. A press opens it, also when the user opened it before. */
export function OpenLine({
	action,
	isPill,
	markClassName,
	isAimed,
	onReturnFocus,
}: {
	action: FleetAction;
	/** Over the pill, each line starts with its kind, as the pill does. */
	isPill: boolean;
	/** The width of the row's key, so the names start where its "Open" does. */
	markClassName: string;
	isAimed: (event: MouseEvent) => boolean;
	onReturnFocus: () => void;
}) {
	const { isPending, onClick } = useOpenAction(action, isAimed);
	const nameRef = useRef<HTMLSpanElement>(null);
	const { id, label, isOpened, isDone } = action;
	const mark = isDone ? "Done" : isOpened ? "Opened" : null;
	const tick = mark && (
		<LuCheck
			role="img"
			aria-label={mark}
			className="size-3.5 shrink-0 text-muted-foreground"
		/>
	);
	return (
		<HeldKeyBox onReturnFocus={onReturnFocus}>
			<NameTooltip name={label} nameRef={nameRef}>
				<button
					type="button"
					data-fleet-action-line={id}
					aria-disabled={isPending}
					className={cn(
						"-outline-offset-2 flex h-7 w-full items-center text-left text-foreground aria-disabled:opacity-50",
						isPill ? "gap-1.5 pr-3 pl-[5px] text-xs" : "gap-2 px-2 text-sm",
						isDone ? "opacity-50" : "hover:bg-muted",
					)}
					{...keepsFocus}
					onClick={onClick}
				>
					{isPill ? (
						<ItemMark kind={action.kind} />
					) : (
						<span className={cn("flex shrink-0 justify-center", markClassName)}>
							{tick}
						</span>
					)}
					<span
						ref={nameRef}
						className={cn("min-w-0 truncate", isPill && "flex-1")}
					>
						{label}
					</span>
					{isPill && tick}
				</button>
			</NameTooltip>
		</HeldKeyBox>
	);
}
