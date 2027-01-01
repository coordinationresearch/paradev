import type { Priority } from "../../utils/queue";
import { FleetMarkIcon } from "../FleetMarkIcon";

/** A mark small enough for an icon's corner. */
export function FleetMarkBadge({ priority }: { priority: Priority }) {
	return (
		<FleetMarkIcon
			priority={priority}
			className={
				// The "!" is a hole, and black behind it keeps the icon's color from showing through.
				priority === "urgent"
					? "size-2.5 bg-[radial-gradient(closest-side,#000_75%,transparent_80%)]"
					: "size-2.5"
			}
		/>
	);
}
