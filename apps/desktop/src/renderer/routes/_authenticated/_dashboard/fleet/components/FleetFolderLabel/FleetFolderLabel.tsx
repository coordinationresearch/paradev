import { FLEET_ICON_SIZE } from "../../utils/sidebarLayout";
import { FleetCount } from "../FleetCount";
import { splitFolderEmoji } from "./utils/splitFolderEmoji";

/**
 * A folder header's label: the name as the stage hook stores it, lowercase,
 * shown capitalized ("✋ Quick"), then its row count. Its emoji sits as a
 * project's icon does, so both names start in one column.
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
	const { emoji, title } = splitFolderEmoji(name);
	return (
		<>
			<span
				data-fleet-folder={name}
				data-fleet-folder-id={sectionId}
				className="flex min-w-0 scroll-mt-1 items-center gap-1"
			>
				<span
					className={`flex shrink-0 items-center justify-center ${FLEET_ICON_SIZE}`}
				>
					{emoji}
				</span>
				<span className="truncate capitalize">{title}</span>
			</span>
			<FleetCount count={count} />
		</>
	);
}
