import { usePriorityRow } from "../../utils/priorityRowContext";
import { splitMark } from "../../utils/queue";
import { FleetMarkIcon } from "../FleetMarkIcon";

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
			{/* The "!" is a hole, and black behind it keeps the project icon's color from showing through. */}
			<FleetMarkIcon
				priority={priority}
				className={
					priority === "urgent"
						? "size-2.5 bg-[radial-gradient(closest-side,#000_75%,transparent_80%)]"
						: "size-2.5"
				}
			/>
		</span>
	);
}
