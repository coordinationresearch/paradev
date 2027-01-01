import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import type { OpenMark } from "../../../../utils/openMark";
import type { FolderStage } from "../../../../utils/orderSidebar";
import type { PinnedSection } from "../../../../utils/pinnedHeaders";
import { fleetSectionRowClass } from "../../../../utils/sidebarLayout";
import type { ProjectStageCounts } from "../../../../utils/stageCounts";
import { FleetSectionLabel } from "../../../FleetSectionLabel";

/**
 * A pinned copy of a section's header, laid out as the one in the list is so
 * that nothing shifts as one takes over from the other.
 */
export function FleetPinnedSection({
	id,
	section,
	icon,
	label,
	counts,
	switches,
	openMark,
	onJump,
}: {
	id: string;
	section?: PinnedSection;
	icon?: ReactNode;
	label: string;
	counts: ProjectStageCounts | undefined;
	switches?: ReadonlyMap<FolderStage, boolean>;
	openMark: OpenMark | undefined;
	onJump: () => void;
}) {
	return (
		<button
			type="button"
			tabIndex={-1}
			data-fleet-pinned-section={id}
			data-fleet-open={openMark}
			// The click only scrolls, so the terminal keeps the keyboard.
			onMouseDown={(event) => event.preventDefault()}
			onClick={onJump}
			className={cn(
				"group flex shrink-0 items-center",
				fleetSectionRowClass(openMark !== undefined),
			)}
		>
			<FleetSectionLabel
				section={section}
				icon={icon}
				label={label}
				counts={counts}
				switches={switches}
			/>
		</button>
	);
}
