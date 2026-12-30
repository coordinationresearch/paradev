import { cn } from "@superset/ui/utils";
import { useEffect, useState } from "react";
import { useCardRepliesStore } from "../../../../utils/cardReplies";
import { type Left, useGridSlotsStore } from "../../../../utils/gridSlots";
import { keepsFocus } from "../../../../utils/swallowHeld";
import { GridKeys } from "../GridKeys";

/** ⌘Z still works after this. */
const SHOWN_MS = 6_000;

const LEFT_LINE: Record<Left["how"], (title: string) => string> = {
	sent: (title) => `Sent to ${title}`,
	typed: (title) => `Answered ${title}`,
	skipped: (title) => `Skipped ${title}`,
	failed: (title) => `Not sent to ${title}`,
};

/** The session the user dealt with last, for a few seconds. One whose answer is on its way or never got there stays. */
function useLastLeft(): { last: Left | undefined; isSending: boolean } {
	const last = useGridSlotsStore((state) => state.left[0]);
	const isSending = useCardRepliesStore(({ replies }) => {
		const status = last && replies[last.workspaceId]?.status;
		return status === "counting" || status === "sending";
	});
	const [now, setNow] = useState(() => Date.now());
	const endsAt = last ? last.at + SHOWN_MS : 0;
	useEffect(() => {
		const left = endsAt - Date.now();
		if (left <= 0) return;
		const timer = setTimeout(() => setNow(Date.now()), left);
		return () => clearTimeout(timer);
	}, [endsAt]);
	const isShown = isSending || last?.how === "failed" || now < endsAt;
	return { last: isShown ? last : undefined, isSending };
}

/** The top row over the next sessions: what just left, and the keys. */
export function NextBar({
	onBack,
	onKeysClosed,
}: {
	onBack: () => void;
	onKeysClosed: () => void;
}) {
	const { last, isSending } = useLastLeft();
	const isFailed = last?.how === "failed";
	const line =
		last &&
		(isSending ? `Sending to ${last.title}` : LEFT_LINE[last.how](last.title));
	return (
		<div className="drag flex h-full min-w-0 flex-1 items-center gap-1 pr-1 pl-3 text-[13px]">
			{line ? (
				<>
					<output
						title={isFailed ? `${line}. ${last.reason}` : line}
						className={cn(
							"no-drag min-w-0 truncate",
							isFailed ? "text-destructive" : "text-muted-foreground",
						)}
					>
						{line}
					</output>
					<button
						type="button"
						aria-label="Bring it back"
						{...keepsFocus}
						onClick={onBack}
						className="no-drag h-6 shrink-0 rounded-md px-1.5 text-foreground hover:bg-accent/50"
					>
						⌘Z
					</button>
				</>
			) : (
				<span className="font-medium">Next</span>
			)}
			<span className="flex-1" />
			<GridKeys onClose={onKeysClosed} />
		</div>
	);
}
