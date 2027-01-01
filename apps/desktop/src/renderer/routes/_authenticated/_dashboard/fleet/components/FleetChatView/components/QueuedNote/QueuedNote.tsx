import { Trans } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";
import { waitingNote } from "../../../../utils/waitingNote";
import type { WaitingBox } from "../../../FleetLivePane/waitingBox";
import { UnsentButton } from "../UnsentButton";

/** What becomes of the chat's last message, which waits for its agent's Mac. */
export function QueuedNote({ box }: { box: WaitingBox }) {
	const { message, hostName } = box;
	const { status } = message;
	const note = waitingNote(message, { ...box, mac: hostName ?? "its Mac" });
	return (
		<div
			data-fleet-queued={status}
			className={cn(
				"flex flex-wrap items-center justify-end gap-x-3 px-4 pt-1.5 pl-14 text-xs",
				// Under the gray of a Mac that is gone, 80% can't be read.
				box.isLive
					? "text-foreground/80"
					: "text-foreground [&_button]:text-foreground",
			)}
		>
			<output
				className={cn(
					"min-w-0 break-words text-right",
					status === "held" && "text-amber-700 dark:text-amber-400",
				)}
			>
				{note ?? <Trans>Not sent.</Trans>}
			</output>
			{status !== "sending" && status !== "waiting" && (
				<UnsentButton onClick={box.sendAgain}>
					<Trans>Send</Trans>
				</UnsentButton>
			)}
		</div>
	);
}
