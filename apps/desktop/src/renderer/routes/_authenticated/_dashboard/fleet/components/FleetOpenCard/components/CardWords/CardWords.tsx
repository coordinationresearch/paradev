import { cn } from "@superset/ui/utils";
import { LuPaperclip } from "react-icons/lu";
import { isGoing, type WordsView } from "../../../../utils/fleetWords";

/** The exact words, each message by itself, in the app's soft blue for a Draft until they go. What doesn't fit scrolls, and then the message goes from the app. */
export function CardWords({ words }: { words: WordsView }) {
	const { words: messages, files } = words;
	if (messages.length === 0 && files.length === 0) return null;
	return (
		<div
			data-fleet-words-scroll=""
			// The rest of the card is at most 154 points, with a name of four lines.
			className="mt-1.5 flex max-h-[clamp(2.75rem,calc(var(--card-room)-154px),22rem)] flex-col items-end gap-1.5 overflow-y-auto overscroll-contain"
		>
			{messages.map((text, n) => (
				<p
					// biome-ignore lint/suspicious/noArrayIndexKey: two messages may have the same words.
					key={n}
					dir="auto"
					data-fleet-message=""
					className={cn(
						"wrap-anywhere max-w-[92%] shrink-0 whitespace-pre-wrap rounded-[13px] px-[11px] py-[5px] text-[13px] leading-[18px]",
						isGoing(words)
							? "bg-[#0078ff] text-white"
							: "bg-[#cbe1ff] text-foreground dark:bg-[#143b6e]",
					)}
				>
					{text}
				</p>
			))}
			{files.map((name) => (
				<p
					key={name}
					data-fleet-file=""
					className="flex max-w-full shrink-0 items-center gap-1.5 text-muted-foreground text-xs"
				>
					<LuPaperclip aria-hidden className="size-3.5 shrink-0" />
					<span className="wrap-anywhere">{name}</span>
				</p>
			))}
		</div>
	);
}
