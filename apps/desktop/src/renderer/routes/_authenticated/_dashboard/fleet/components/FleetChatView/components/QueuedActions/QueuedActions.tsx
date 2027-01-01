import { Trans } from "@lingui/react/macro";
import { Button } from "@superset/ui/button";
import { cn } from "@superset/ui/utils";
import { keepsFocus } from "../../../../utils/swallowHeld";
import type { WaitingBox } from "../../../FleetLivePane/waitingBox";

/** Left of the message that waits, while the user points at it or tabs to it. */
export function QueuedActions({
	box,
	onEdit,
}: {
	box: WaitingBox;
	/** Puts its words back in the message box. */
	onEdit: () => void;
}) {
	if (box.message.status === "sending") return null;
	const actions = [
		{ key: "edit", label: <Trans>Edit</Trans>, onClick: onEdit },
		{ key: "discard", label: <Trans>Discard</Trans>, onClick: box.discard },
	];
	return (
		<div
			data-queued-actions=""
			className={cn(
				"flex shrink-0 flex-col items-end opacity-0 @md:flex-row transition-opacity focus-within:opacity-100 in-data-walked:opacity-100 group-hover/message:opacity-100",
				// Under the gray of a Mac that is gone, a muted word can't be read.
				box.isLive ? "text-muted-foreground" : "text-foreground",
			)}
		>
			{actions.map(({ key, label, onClick }) => (
				<Button
					key={key}
					variant="ghost"
					size="xs"
					{...keepsFocus}
					onClick={onClick}
				>
					{label}
				</Button>
			))}
		</div>
	);
}
