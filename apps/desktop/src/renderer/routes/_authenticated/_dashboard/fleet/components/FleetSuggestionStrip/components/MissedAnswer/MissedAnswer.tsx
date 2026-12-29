import { LuCopy, LuX } from "react-icons/lu";
import type { FleetMiss } from "../../../../utils/fleetAsks";
import { keepsFocus } from "../../../../utils/swallowHeld";

const BUTTON =
	"flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground";

/** Why the user's last answer wasn't sent, and its words when no row has them any more. */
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
		<div data-fleet-missed-answer className="pl-2">
			<div className="flex items-start">
				<output className="min-w-0 flex-1 break-words py-1 text-muted-foreground text-xs">
					<span className="font-medium text-amber-700 dark:text-amber-400">
						{uncertain ? unsure : "Not sent"}
					</span>
					{!uncertain && why && `: ${why}`}
				</output>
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
			{!isOffered && (
				<div className="flex items-start">
					<p className="line-clamp-3 min-w-0 flex-1 whitespace-pre-wrap break-words pb-1.5 text-foreground text-sm">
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
				</div>
			)}
		</div>
	);
}
