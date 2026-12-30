import { cn } from "@superset/ui/utils";
import { LuCopy, LuX } from "react-icons/lu";
import type { FleetMiss } from "../../../../utils/fleetAsks";
import { keepsFocus } from "../../../../utils/swallowHeld";

const BUTTON =
	"flex size-7 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground";

/** In one line over the terminal, why the user's last answer wasn't sent, and its words when no row has them any more. */
export function MissedAnswer({
	miss: { pick, why, uncertain },
	isOffered,
	onDismiss,
}: {
	miss: FleetMiss;
	/** Its question is still on show, so the user can press again. */
	isOffered: boolean;
	onDismiss: () => void;
}) {
	const unsure =
		why ?? "May have been sent. Look in the terminal before you answer again";
	return (
		<div data-fleet-missed-answer className="flex min-h-7 items-start pl-2">
			<output
				className={cn(
					"min-w-0 break-words py-1.5 text-muted-foreground text-xs",
					!isOffered && "max-w-[65%] shrink-0",
				)}
			>
				<span className="font-medium text-amber-700 dark:text-amber-400">
					{uncertain ? unsure : "Not sent"}
				</span>
				{!uncertain && why && `: ${why}`}
			</output>
			{!isOffered && (
				<>
					<p className="min-w-0 flex-1 truncate py-1.5 pl-2 text-foreground text-xs">
						{pick.text}
					</p>
					<button
						type="button"
						aria-label="Copy your answer"
						className={BUTTON}
						{...keepsFocus}
						onClick={() => void navigator.clipboard.writeText(pick.text)}
					>
						<LuCopy className="size-3.5" />
					</button>
				</>
			)}
			<button
				type="button"
				aria-label="Dismiss"
				className={BUTTON}
				{...keepsFocus}
				onClick={onDismiss}
			>
				<LuX className="size-3.5" />
			</button>
		</div>
	);
}
