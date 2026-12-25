import { FleetCount } from "../FleetCount";

/**
 * A folder header's label: the name as the stage hook stores it, lowercase,
 * shown capitalized ("✋ Quick"), then its row count.
 */
export function FleetFolderLabel({
	name,
	count,
	sectionId,
}: {
	name: string;
	count: number;
	/** Where a project's stage count scrolls to. */
	sectionId?: string;
}) {
	return (
		<>
			<span
				data-fleet-folder={name}
				data-fleet-folder-id={sectionId}
				className="scroll-mt-1 truncate capitalize"
			>
				{name}
			</span>
			<FleetCount count={count} />
		</>
	);
}
