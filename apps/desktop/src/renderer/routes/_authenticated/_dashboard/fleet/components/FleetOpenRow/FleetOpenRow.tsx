import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import type { FleetAction } from "main/lib/fleet-actions";
import { type MouseEvent, useId, useRef } from "react";
import { LuChevronUp } from "react-icons/lu";
import type { OpenList } from "../../hooks/useOpenList";
import { liveItems } from "../../utils/fleetActions";
import { keepsFocus } from "../../utils/swallowHeld";
import { HeldKeyBox } from "./components/HeldKeyBox";
import { ItemList, listHeight } from "./components/ItemList";
import { OpenNext } from "./components/OpenNext";
import { OpenPill } from "./components/OpenPill";
import { OpenWords } from "./components/OpenWords";
import { useListEscape } from "./hooks/useListEscape";
import { useRoom } from "./hooks/useRoom";

/** Opaque, since what is behind it has text. An outline takes no room, so its lines line up with the row's. */
const OVER =
	"pointer-events-auto mb-1 rounded-md bg-popover ring-2 ring-background outline -outline-offset-1 outline-border";

/** As round as the pill under it, in its glass. Opaque too. */
const OVER_PILL =
	"pointer-events-auto mb-1 rounded-[14px] outline-[0.5px] -outline-offset-[0.5px] outline-foreground/10 outline-solid bg-[image:linear-gradient(var(--fleet-frost),var(--fleet-frost))] bg-popover";

/** Words with their header and buttons. A long draft leaves less over the pill. */
const WORDS_ROOM = 160;

/**
 * Opens what a session prepared for a person. Nothing opens until a press or
 * the launcher's ⌃⌥O, and the row goes when nothing is left to open. With
 * several items it opens the next one.
 *
 * A list of them all, or the words that one of them would send, opens right
 * above it. That takes no height, so nothing makes room for it. The row gets as
 * wide as it needs, so what is left of it stays in view. Beside an answer in a
 * narrow pane, the list is over the answer too.
 *
 * In the chat view it is a pill, and what opens is as wide as the pill's row.
 */
export function FleetOpenRow({
	className,
	isBesideAnswer = false,
	isPill = false,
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
	/** Over the chat's message box, in a row that places what opens. */
	isPill?: boolean;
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
	const wanted = open === "words" ? WORDS_ROOM : listHeight(items.length);
	const room = useRoom(open !== null, boxRef, findPane, isPill ? wanted : 0);
	const isOverAnswer = isBesideAnswer && isOpen;
	const markClassName = hasKey && !isPill ? "w-[49px]" : "w-3.5";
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
	const isKeyForWords = sender != null && sender.id !== action.id;
	return (
		<div
			ref={boxRef}
			className={cn(
				"flex h-7 min-w-0 flex-col",
				!isPill && "rounded-md bg-muted/60",
				!isPill && open && "ring-2 ring-background",
				className,
			)}
		>
			{isPill ? (
				<OpenPill
					// A press that began on another action isn't for this one.
					key={action.id}
					action={action}
					count={count}
					hasKey={hasKey && !isKeyForWords}
					open={open}
					listId={listId}
					isAimed={isAimed}
					onList={() => {
						if (open === "words") onCloseWords();
						setOpen(open !== "list");
					}}
					onReturnFocus={onReturnFocus}
				/>
			) : (
				<div
					className={cn(
						"flex h-full shrink-0 items-center overflow-hidden rounded-md",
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
						isKeyForWords={isKeyForWords}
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
			)}
			{open && (
				// Drawn above the row, but after it in the page, so Tab goes from the row into it.
				<div
					className={cn(
						"pointer-events-none z-20 order-first flex",
						!isPill && "justify-end",
						isPill
							? "absolute inset-x-0 bottom-full flex-col"
							: isOverAnswer
								? "@min-[60rem]/strip:relative absolute inset-x-0 @min-[60rem]/strip:inset-auto @min-[60rem]/strip:bottom-auto bottom-full @min-[60rem]/strip:h-0 @min-[60rem]/strip:flex-col"
								: "relative h-0 flex-col",
					)}
					style={
						isPill && room?.drop
							? { bottom: `calc(100% - ${room.drop}px)` }
							: undefined
					}
				>
					{words && sender ? (
						<OpenWords
							// A press that began on other words isn't for these.
							key={words.key}
							className={cn(
								isPill ? OVER_PILL : OVER,
								"w-full max-w-140 shrink-0 overflow-hidden",
								isPill ? "self-start" : "self-end",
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
								isPill ? OVER_PILL : OVER,
								isOverAnswer
									? "@min-[60rem]/strip:shrink-0 min-w-0"
									: "shrink-0",
								isPill && "max-w-full self-start",
							)}
							items={items}
							isPill={isPill}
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
