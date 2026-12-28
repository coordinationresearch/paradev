import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import type { FleetAction } from "main/lib/fleet-actions";
import { type MouseEvent, useId, useRef } from "react";
import { LuChevronUp } from "react-icons/lu";
import type { OpenList } from "../../hooks/useOpenList";
import { liveItems } from "../../utils/fleetActions";
import { keepsFocus } from "../../utils/swallowHeld";
import { HeldKeyBox } from "./components/HeldKeyBox";
import { OpenLine } from "./components/OpenLine";
import { OpenNext } from "./components/OpenNext";
import { useListEscape } from "./hooks/useListEscape";

/**
 * Opens what a session prepared for a person. Nothing opens until a press or
 * the launcher's ⌃⌥O, and the row goes when nothing is left to open. With
 * several items it opens the next one. A list of them all opens over what is
 * above, as wide as the nearest positioned box, so nothing makes room for it.
 */
export function FleetOpenRow({
	className,
	isBesideAnswer = false,
	action,
	list: { items, hasKey, isOpen, setOpen },
	isAimed,
	isTerminal,
	onReturnFocus,
}: {
	className?: string;
	/** It shares its line with an answer, so without much room it has no label. */
	isBesideAnswer?: boolean;
	/** The next item. */
	action: FleetAction;
	list: OpenList;
	/** Whether a click was meant for this row, and not for what it took the place of. */
	isAimed: (event: MouseEvent) => boolean;
	/** Whether an Escape typed there closes the list too. */
	isTerminal: (target: Element) => boolean;
	/** Takes the focus when a part of the row goes away with it. */
	onReturnFocus: () => void;
}) {
	const boxRef = useRef<HTMLDivElement>(null);
	const listId = useId();
	const count = liveItems(items).length;
	useListEscape(isOpen, {
		isOurs: (target) => {
			const box = boxRef.current;
			if (!box || box.closest("[inert]")) return false;
			return box.contains(target) || isTerminal(target);
		},
		onClose: () => {
			onReturnFocus();
			setOpen(false);
		},
	});
	return (
		<div
			ref={boxRef}
			className={cn("h-7 min-w-0 rounded-md bg-muted/60", className)}
		>
			<div
				className={cn(
					"flex h-full items-center overflow-hidden rounded-md",
					count > 1 && "hover:bg-muted",
				)}
			>
				<OpenNext
					// A press that began on another action isn't for this one.
					key={action.id}
					action={action}
					count={count}
					isBesideAnswer={isBesideAnswer}
					hasKey={hasKey}
					isAimed={isAimed}
					onReturnFocus={onReturnFocus}
				/>
				{count > 1 && (
					<HeldKeyBox onReturnFocus={onReturnFocus}>
						<Tooltip>
							<TooltipTrigger asChild>
								<button
									type="button"
									data-fleet-action-list=""
									aria-label="List everything to open"
									aria-expanded={isOpen}
									aria-controls={isOpen ? listId : undefined}
									className="mr-1 flex size-6 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground"
									{...keepsFocus}
									onClick={(event) => {
										if (isAimed(event)) setOpen(!isOpen);
									}}
								>
									<LuChevronUp
										className={cn("size-3.5", isOpen && "rotate-180")}
									/>
								</button>
							</TooltipTrigger>
							<TooltipContent side="top">
								{isOpen ? "Hide the list" : "Show the list"}
							</TooltipContent>
						</Tooltip>
					</HeldKeyBox>
				)}
			</div>
			{isOpen && (
				// Three lines. An outline takes no room, so they line up with the row.
				<ul
					id={listId}
					className="absolute inset-x-0 bottom-full z-20 mb-1 max-h-21 overflow-y-auto rounded-md bg-popover ring-2 ring-background outline -outline-offset-1 outline-border"
				>
					{items.map((item) => (
						<li key={item.id}>
							<OpenLine
								action={item}
								isAimed={isAimed}
								onReturnFocus={onReturnFocus}
							/>
						</li>
					))}
				</ul>
			)}
		</div>
	);
}
