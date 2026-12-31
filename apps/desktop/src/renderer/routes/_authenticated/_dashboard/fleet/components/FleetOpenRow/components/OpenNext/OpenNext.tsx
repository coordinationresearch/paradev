import { cn } from "@superset/ui/utils";
import type { FleetAction } from "main/lib/fleet-actions";
import { type MouseEvent, useRef } from "react";
import { keepsFocus } from "../../../../utils/swallowHeld";
import { FleetKeys } from "../../../FleetKeys";
import { useOpenAction } from "../../hooks/useOpenAction";
import { HeldKeyBox } from "../HeldKeyBox";
import { NameTooltip } from "../NameTooltip";

/** Opens the next item, as the launcher's ⌃⌥O does. */
export function OpenNext({
	action,
	count,
	isBesideAnswer,
	isQuiet,
	hasKey,
	isKeyForWords,
	open,
	markClassName,
	isAimed,
	onReturnFocus,
}: {
	action: FleetAction;
	/** How many items aren't done. */
	count: number;
	isBesideAnswer: boolean;
	isQuiet: boolean;
	hasKey: boolean;
	/** The key means another item, whose words are over the row. */
	isKeyForWords: boolean;
	/** What is over the row. The list names the items, so the row doesn't. */
	open: "list" | "words" | null;
	/** The width of the key, which the list's lines have for their checks. */
	markClassName: string;
	isAimed: (event: MouseEvent) => boolean;
	onReturnFocus: () => void;
}) {
	const { isPending, onClick } = useOpenAction(action, isAimed);
	const nameRef = useRef<HTMLSpanElement>(null);
	const showsKey = hasKey && !isKeyForWords;
	return (
		<HeldKeyBox className="min-w-0 flex-1" onReturnFocus={onReturnFocus}>
			<NameTooltip name={action.label} nameRef={nameRef} isOff={open !== null}>
				<button
					type="button"
					data-fleet-action=""
					aria-keyshortcuts={showsKey ? "Control+Alt+O" : undefined}
					// A disabled button would let a second click take the terminal's focus.
					aria-disabled={isPending}
					className={cn(
						"-outline-offset-2 flex h-7 w-full items-center gap-2 px-2 text-left aria-disabled:opacity-50",
						isQuiet
							? "text-muted-foreground text-xs hover:text-foreground"
							: "text-foreground text-sm hover:bg-muted",
					)}
					{...keepsFocus}
					onClick={onClick}
				>
					{showsKey ? (
						<FleetKeys
							keys="⌃⌥O"
							tone={isQuiet ? "plain" : "main"}
							className={markClassName}
						/>
					) : (
						(hasKey || open === "list") && (
							<span className={cn("shrink-0", markClassName)} />
						)
					)}
					<span
						className={cn(
							"shrink-0 font-medium",
							isQuiet && "text-foreground/80",
						)}
					>
						{count > 1 ? `Open ${count}` : "Open"}
					</span>
					{open !== "list" && (
						<span
							ref={nameRef}
							className={cn(
								"min-w-0 flex-1 truncate",
								isBesideAnswer && "@max-[70rem]/strip:sr-only",
							)}
						>
							{action.label}
						</span>
					)}
				</button>
			</NameTooltip>
		</HeldKeyBox>
	);
}
