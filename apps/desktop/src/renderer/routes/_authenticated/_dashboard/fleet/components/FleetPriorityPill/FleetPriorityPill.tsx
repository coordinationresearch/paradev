import { useLingui } from "@lingui/react/macro";
import { XIcon } from "lucide-react";
import type { Priority } from "../../utils/queue";
import { FleetMarkIcon } from "../FleetMarkIcon";

/** The mark the new session will get. A click takes it off. */
export function FleetPriorityPill({
	priority,
	onRemove,
}: {
	priority: Priority;
	onRemove: () => void;
}) {
	const { t } = useLingui();
	const label =
		priority === "urgent"
			? t({ message: "Urgent" })
			: t({ message: "Important" });
	return (
		<button
			type="button"
			data-fleet-priority-pill={priority}
			aria-label={`${t({ message: "Remove" })}: ${label}`}
			// Keeps the caret in the prompt.
			onMouseDown={(event) => event.preventDefault()}
			onClick={onRemove}
			className="group flex h-[26px] shrink-0 items-center gap-1.5 rounded-md px-1.5 text-foreground text-xs transition-colors hover:bg-foreground/10"
		>
			<span aria-hidden className="flex size-3.5 items-center justify-center">
				<FleetMarkIcon
					priority={priority}
					className="size-3.5 group-hover:hidden"
				/>
				<XIcon className="hidden size-3.5 text-muted-foreground group-hover:block" />
			</span>
			{label}
		</button>
	);
}
