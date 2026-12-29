import { Kbd } from "@superset/ui/kbd";
import { cn } from "@superset/ui/utils";
import type { MouseEvent } from "react";
import { keepsFocus } from "../../../../utils/swallowHeld";

const KEY = "h-4 border border-muted-foreground/40 bg-transparent";

/**
 * The ↩ after an answer drawn in a message box, then which of the answers it is
 * and the arrows to the others. A click presses each too.
 */
export function AnswerKey({
	isShown,
	place,
	count,
	onPress,
	onNext,
}: {
	isShown: boolean;
	/** Which answer this is, from 1. */
	place: number;
	count: number;
	onPress: (event: MouseEvent) => void;
	onNext: () => void;
}) {
	const button = cn(
		"ml-2 inline-flex h-[1lh] items-center align-top",
		isShown && "pointer-events-auto",
	);
	const arrows = `${place > 1 ? "↑" : ""}${place < count ? "↓" : ""}`;
	return (
		// One piece, so a long answer never leaves a part of it on the row above.
		<span className="whitespace-nowrap">
			<button
				type="button"
				tabIndex={-1}
				aria-label="Send this answer"
				aria-keyshortcuts="Enter"
				className={button}
				{...keepsFocus}
				onClick={onPress}
			>
				<Kbd className={KEY}>{"↩\uFE0E"}</Kbd>
			</button>
			{count > 1 && (
				<button
					type="button"
					tabIndex={-1}
					data-fleet-next-answer=""
					aria-label={`Answer ${place} of ${count}, show the next`}
					aria-keyshortcuts="ArrowDown"
					className={cn(
						button,
						"gap-1.5 font-sans text-muted-foreground hover:text-foreground",
					)}
					{...keepsFocus}
					onClick={onNext}
				>
					{/* Only the words are small: the button is as tall as a line of the answer, like the one before it. */}
					<span className="text-xs">
						{place}/{count}
					</span>
					<Kbd className={KEY}>{arrows}</Kbd>
				</button>
			)}
		</span>
	);
}
