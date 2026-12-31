import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import type { FleetAction } from "main/lib/fleet-actions";
import { type MouseEvent, useId, useRef } from "react";
import { LuChevronUp } from "react-icons/lu";
import type { OpenList } from "../../hooks/useOpenList";
import { liveItems } from "../../utils/fleetActions";
import { keepsFocus } from "../../utils/swallowHeld";
import { HeldKeyBox } from "./components/HeldKeyBox";
import { ItemList } from "./components/ItemList";
import { OpenNext } from "./components/OpenNext";
import { OpenWords } from "./components/OpenWords";
import { useListEscape } from "./hooks/useListEscape";
import { useRoom } from "./hooks/useRoom";

/** Opaque, since what is behind it has text. An outline takes no room, so its lines line up with the row's. */
const OVER =
	"pointer-events-auto mb-1 rounded-md bg-popover ring-2 ring-background outline -outline-offset-1 outline-border";

/**
 * Opens what a session prepared for a person. Nothing opens until a press or
 * the launcher's ⌃⌥O, and the row goes when nothing is left to open. With
 * several items it opens the next one.
 *
 * A list of them all, or the words that one of them would send, opens right
 * above it. That takes no height, so nothing makes room for it. The row gets as
 * wide as it needs, so what is left of it stays in view. Beside an answer in a
 * narrow pane, the list is over the answer too.
 */
export function FleetOpenRow({
	className,
	isBesideAnswer = false,
	isQuiet = false,
	action,
	list: { items, hasKey, hasWordsKey, isOpen, words, setOpen },
	hasSendKey = false,
	isAimed,
	isTerminal,
	findPane,
	onSendWords,
	onCloseWords,
	onReturnFocus,
}: {
	className?: string;
	/** It shares its line with an answer, so without much room it has no label. */
	isBesideAnswer?: boolean;
	/** In small faint text on no background, for under a message box. */
	isQuiet?: boolean;
	/** The next item. */
	action: FleetAction;
	list: OpenList;
	/** ⌥↩ in the terminal under it sends the words on show. */
	hasSendKey?: boolean;
	/** Whether a click was meant for this row, and not for what it took the place of. */
	isAimed: (event: MouseEvent) => boolean;
	/** Whether an Escape typed there closes what is open too. */
	isTerminal: (target: Element) => boolean;
	/** The box that what opens stays in. */
	findPane: () => Element | null | undefined;
	onSendWords: (key: string, at: number) => void;
	onCloseWords: () => void;
	/** Takes the focus when a part of the row goes away with it. */
	onReturnFocus: () => void;
}) {
	const boxRef = useRef<HTMLDivElement>(null);
	const listId = useId();
	const count = liveItems(items).length;
	const sender = words && items.find(({ id }) => id === words.id);
	const open = sender ? "words" : isOpen ? "list" : null;
	const room = useRoom(open !== null, boxRef, findPane);
	const isOverAnswer = isBesideAnswer && isOpen;
	const markClassName = hasKey ? "w-[49px]" : "w-3.5";
	useListEscape(open !== null, {
		isOurs: (target) => {
			const box = boxRef.current;
			if (!box || box.closest("[inert]")) return false;
			return box.contains(target) || isTerminal(target);
		},
		onClose: () => {
			onReturnFocus();
			if (open === "words") onCloseWords();
			else setOpen(false);
		},
	});
	return (
		<div
			ref={boxRef}
			className={cn(
				"flex h-7 min-w-0 flex-col rounded-md",
				!isQuiet && "bg-muted/60",
				open && "ring-2 ring-background",
				className,
			)}
		>
			<div
				className={cn(
					"flex h-full shrink-0 items-center overflow-hidden rounded-md",
					count > 1 && !isQuiet && "hover:bg-muted",
				)}
			>
				<OpenNext
					// A press that began on another action isn't for this one.
					key={action.id}
					action={action}
					count={count}
					isBesideAnswer={isBesideAnswer}
					isQuiet={isQuiet}
					hasKey={hasKey}
					isKeyForWords={sender != null && sender.id !== action.id}
					open={open}
					markClassName={markClassName}
					isAimed={isAimed}
					onReturnFocus={onReturnFocus}
				/>
				{count > 1 && (
					// It keeps its room under the words, so the row stays put.
					<HeldKeyBox
						className={cn(open === "words" && "invisible")}
						onReturnFocus={onReturnFocus}
					>
						<Tooltip>
							<TooltipTrigger asChild>
								<button
									type="button"
									data-fleet-action-list=""
									aria-label="List everything to open"
									aria-expanded={isOpen}
									aria-controls={isOpen ? listId : undefined}
									className="mr-[3px] flex size-6 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground"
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
							{/* It would be over the list's last line. */}
							{!isOpen && (
								<TooltipContent side="top">Show the list</TooltipContent>
							)}
						</Tooltip>
					</HeldKeyBox>
				)}
			</div>
			{open && (
				// Drawn above the row, but after it in the page, so Tab goes from the row into it.
				<div
					className={cn(
						"pointer-events-none z-20 order-first flex justify-end",
						isOverAnswer
							? "@min-[60rem]/strip:relative absolute inset-x-0 @min-[60rem]/strip:inset-auto @min-[60rem]/strip:bottom-auto bottom-full @min-[60rem]/strip:h-0 @min-[60rem]/strip:flex-col"
							: "relative h-0 flex-col",
					)}
				>
					{words && sender ? (
						<OpenWords
							// A press that began on other words isn't for these.
							key={words.key}
							className={cn(
								OVER,
								"w-full max-w-140 shrink-0 self-end overflow-hidden",
							)}
							action={sender}
							words={words}
							hasSendKey={hasSendKey}
							hasPeerKey={hasWordsKey}
							room={room?.above}
							isAimed={isAimed}
							onSend={onSendWords}
							onReturnFocus={onReturnFocus}
						/>
					) : (
						<ItemList
							id={listId}
							className={cn(
								OVER,
								isOverAnswer
									? "@min-[60rem]/strip:shrink-0 min-w-0"
									: "shrink-0",
							)}
							items={items}
							markClassName={markClassName}
							room={room?.above}
							minWidth={isOverAnswer ? room?.width : undefined}
							isAimed={isAimed}
							onReturnFocus={onReturnFocus}
						/>
					)}
					{isOverAnswer && (
						// Keeps it above the row while the pane is wide enough, and gives way first.
						<div
							className="@min-[60rem]/strip:hidden min-w-0"
							style={{ width: room?.right ?? 0, flexShrink: 9999 }}
						/>
					)}
				</div>
			)}
		</div>
	);
}
