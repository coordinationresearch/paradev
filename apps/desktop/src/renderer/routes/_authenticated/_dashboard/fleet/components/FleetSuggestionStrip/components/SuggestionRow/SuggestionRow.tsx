import { Kbd } from "@superset/ui/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";

/** The last character keeps ↩ from drawing as an emoji. */
const TAKE_KEYS = "⌥↩\uFE0E";

/** One answer, its key, and where it came from. Its height never changes. */
export function SuggestionRow({
	text,
	isSending,
	onTake,
}: {
	text: string;
	isSending: boolean;
	onTake: () => void;
}) {
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<button
					type="button"
					data-fleet-suggestion=""
					aria-disabled={isSending}
					aria-keyshortcuts="Alt+Enter"
					className={cn(
						"@container mt-2 flex h-8 w-full shrink-0 items-center gap-2 rounded-md bg-muted/60 px-2 text-left text-foreground text-sm",
						isSending ? "cursor-default" : "hover:bg-muted",
					)}
					// The terminal keeps the focus.
					onMouseDown={(event) => event.preventDefault()}
					onKeyDown={(event) => {
						if (event.repeat) event.preventDefault();
					}}
					onClick={onTake}
				>
					<Kbd className="shrink-0 border border-muted-foreground/40 bg-transparent">
						{TAKE_KEYS}
					</Kbd>
					<span
						className={cn(
							"min-w-0 flex-1 truncate",
							isSending && "text-muted-foreground",
						)}
					>
						{text}
					</span>
					<span className="shrink-0 text-muted-foreground text-xs @max-[15rem]:hidden">
						{isSending ? "sending…" : "recommended"}
					</span>
				</button>
			</TooltipTrigger>
			<TooltipContent
				side="top"
				align="start"
				className="max-w-md whitespace-pre-wrap"
			>
				{text}
			</TooltipContent>
		</Tooltip>
	);
}
