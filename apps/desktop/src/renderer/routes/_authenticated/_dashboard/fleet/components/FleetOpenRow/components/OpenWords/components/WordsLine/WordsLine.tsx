import { cn } from "@superset/ui/utils";
import type { ReactNode, RefObject } from "react";
import { LuPaperclip } from "react-icons/lu";
import type { WordsView } from "../../../../../../utils/fleetWords";

/** The words on one line, for a pane with no room for more. What doesn't fit scrolls. */
export function WordsLine({
	className,
	wordsClassName,
	wordsRef,
	isHidden = false,
	words: { words, files },
	recipient,
	note,
	noteClassName,
	children,
}: {
	className?: string;
	wordsClassName: string;
	wordsRef?: RefObject<HTMLDivElement | null>;
	/** It only keeps its room, to measure whether the words would fit. */
	isHidden?: boolean;
	words: WordsView;
	recipient: ReactNode;
	note: string;
	noteClassName: string;
	/** What the user can do with them. */
	children: ReactNode;
}) {
	const count = words.length;
	return (
		<div
			aria-hidden={isHidden || undefined}
			className={cn(
				"flex h-7 items-center",
				isHidden && "invisible",
				className,
			)}
		>
			{note && (
				<output className={cn("min-w-0 truncate pl-2 text-xs", noteClassName)}>
					{note}
				</output>
			)}
			{files.length > 0 && (
				<span className="flex shrink-0 items-center gap-1 pl-2 text-muted-foreground text-xs">
					<LuPaperclip aria-label="Files" className="size-3.5" />
					{files.length}
				</span>
			)}
			<div
				ref={wordsRef}
				data-fleet-words-scroll={isHidden ? undefined : ""}
				className={cn(
					"wrap-anywhere h-7 flex-1 overflow-y-auto px-2 text-foreground text-sm leading-7",
					wordsClassName,
				)}
			>
				{count === 0 && recipient}
				{words.map((text, n) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: two messages may have the same words.
					<p key={n} className="min-h-7">
						{n === 0 && recipient}
						{count > 1 && (
							<span className="mr-2 text-muted-foreground text-xs tabular-nums">
								{n + 1}/{count}
							</span>
						)}
						<span
							dir="auto"
							data-fleet-message={isHidden ? undefined : ""}
							className="whitespace-pre-wrap"
						>
							{text}
						</span>
					</p>
				))}
				{files.map((name) => (
					<p
						key={name}
						className="truncate text-muted-foreground text-xs leading-7"
					>
						{name}
					</p>
				))}
			</div>
			{children}
		</div>
	);
}
