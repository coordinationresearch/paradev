import { Kbd } from "@superset/ui/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import { type MouseEvent, useId } from "react";
import { LuPencil } from "react-icons/lu";
import { TAKE } from "../../../../utils/fleetAsks";
import { keepsFocus } from "../../../../utils/swallowHeld";
import { isKeyTaken } from "../../utils/isKeyTaken";

/** The last character keeps ↩ from drawing as an emoji. */
const TAKE_KEYS = "⌥↩\uFE0E";

/** One answer, its key, and what it is. The recommendation is one line, and the others show all their words. */
export function SuggestionRow({
	n,
	text,
	sends = true,
	isHis = false,
	hasKeys = true,
	onPress,
	onEdit,
}: {
	/** `TAKE`, or the suggested answer's place. */
	n: number;
	text: string;
	/** A press sends it. Otherwise it opens the text for editing. */
	sends?: boolean;
	/** The words are the user's edit of the answer. */
	isHis?: boolean;
	/** The strip takes its keys now. */
	hasKeys?: boolean;
	onPress: (event: MouseEvent) => void;
	/** Opens the text for editing. Take has none. */
	onEdit?: (event: MouseEvent) => void;
}) {
	const textId = useId();
	const isTake = n === TAKE;
	const note = isTake
		? "recommended"
		: isHis
			? "your edit"
			: sends
				? null
				: "edit first";
	const hasKey = hasKeys && !isKeyTaken(n);
	const hasEditKey = hasKeys && !isKeyTaken(n, true);
	const answer = (
		<button
			type="button"
			data-fleet-suggestion={isTake ? "" : n}
			aria-keyshortcuts={
				hasKey ? (isTake ? "Alt+Enter" : `Alt+${n}`) : undefined
			}
			className={cn(
				"-outline-offset-2 flex min-w-0 flex-1 gap-2 px-2 text-left text-foreground text-sm",
				isTake ? "h-full items-center" : "items-baseline py-1.5",
			)}
			{...keepsFocus}
			onClick={onPress}
		>
			{hasKey && (
				<Kbd className="min-w-9 shrink-0 border border-muted-foreground/40 bg-transparent">
					{isTake ? TAKE_KEYS : `⌥${n}`}
				</Kbd>
			)}
			<span
				id={textId}
				className={cn(
					"min-w-0",
					// Its label follows the words, so it stays put as the rest of the line changes.
					isTake ? "truncate" : "flex-1 whitespace-pre-wrap break-words",
				)}
			>
				{text}
			</span>
			{note && (
				<span
					className={cn(
						"shrink-0 text-muted-foreground text-xs",
						// The answer's own words come first in the shared line.
						isTake ? "@max-[60rem]/strip:hidden" : "@max-[15rem]:hidden",
					)}
				>
					{note}
				</span>
			)}
		</button>
	);
	return (
		<div
			className={cn(
				"group/row flex items-center hover:bg-muted",
				// As wide as its words. A container's own words don't widen it.
				isTake ? "h-full min-w-0" : "@container min-h-8 w-full",
			)}
		>
			{isTake ? (
				<Tooltip>
					<TooltipTrigger asChild>{answer}</TooltipTrigger>
					<TooltipContent
						side="top"
						align="start"
						className="max-w-md whitespace-pre-wrap"
					>
						{text}
					</TooltipContent>
				</Tooltip>
			) : (
				answer
			)}
			{onEdit && (
				<Tooltip>
					<TooltipTrigger asChild>
						<button
							type="button"
							// Error reports copy a clicked button's label, so its words aren't in it.
							aria-label={`Edit answer ${n}`}
							aria-describedby={textId}
							aria-keyshortcuts={hasEditKey ? `Alt+Shift+${n}` : undefined}
							data-fleet-suggestion-edit={n}
							className={cn(
								"mr-1 flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground focus-visible:opacity-100 group-hover/row:opacity-100",
								sends && "opacity-0",
							)}
							{...keepsFocus}
							onClick={onEdit}
						>
							<LuPencil className="size-3.5" />
						</button>
					</TooltipTrigger>
					<TooltipContent side="top">
						{hasEditKey ? `Edit (⌥⇧${n})` : "Edit"}
					</TooltipContent>
				</Tooltip>
			)}
		</div>
	);
}
