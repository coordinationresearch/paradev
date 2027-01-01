import { usePriorityRow } from "../../utils/priorityRowContext";
import { splitMark } from "../../utils/queue";
import { FleetMarkBadge } from "../FleetMarkBadge";

/** The mark of a row in Priority, on the corner of its project's icon. */
export function FleetPriorityMark({ name }: { name: string }) {
	const isPriorityRow = usePriorityRow() !== null;
	const { priority } = splitMark(name);
	if (!isPriorityRow || priority === null) return null;
	return (
		<span
			data-fleet-mark=""
			className="pointer-events-none absolute -top-1 left-2"
		>
			<FleetMarkBadge priority={priority} />
		</span>
	);
}
