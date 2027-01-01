import type { ReactNode } from "react";
import type { Priority } from "../../utils/queue";
import { FleetMarkBadge } from "../FleetMarkBadge";
import { FleetMarkIcon } from "../FleetMarkIcon";

/**
 * A marked session's emoji with the mark on its corner, as Priority has it on
 * the project's icon. It stays out of a name that
 * scrolls or is cut, and needs 4px over its line for the mark. Without an
 * emoji, the mark stands before the name.
 */
export function FleetMarkedFace({
	face,
	priority,
}: {
	face: ReactNode;
	priority: Priority;
}) {
	if (!face)
		return <FleetMarkIcon priority={priority} className="mr-1 self-center" />;
	return (
		<span className="shrink-0 whitespace-pre">
			<span className="relative inline-block">
				{face}
				<span
					data-fleet-row-mark=""
					className="pointer-events-none absolute -top-[3px] -right-1 flex"
				>
					<FleetMarkBadge priority={priority} />
				</span>
			</span>{" "}
		</span>
	);
}
