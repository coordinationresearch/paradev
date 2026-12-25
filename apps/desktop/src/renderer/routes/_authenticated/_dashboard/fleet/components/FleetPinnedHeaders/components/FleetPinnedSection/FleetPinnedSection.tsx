import { cn } from "@superset/ui/utils";
import type { PinnedSection } from "../../../../utils/pinnedHeaders";
import { fleetSectionRowClass } from "../../../../utils/sidebarLayout";
import type { ProjectStageCounts } from "../../../../utils/stageCounts";
import { FleetSectionLabel } from "../../../FleetSectionLabel";

/**
 * A pinned copy of the Priority or Sessions header, laid out as the one in the
 * list is so that nothing shifts as one takes over from the other.
 */
export function FleetPinnedSection({
	section,
	label,
	counts,
	isActive,
	onJump,
}: {
	section: PinnedSection;
	label: string;
	counts: ProjectStageCounts;
	isActive: boolean;
	onJump: () => void;
}) {
	return (
		<button
			type="button"
			tabIndex={-1}
			data-fleet-pinned-section={section}
			// The click only scrolls, so the terminal keeps the keyboard.
			onMouseDown={(event) => event.preventDefault()}
			onClick={onJump}
			className={cn(
				"flex shrink-0 items-center",
				fleetSectionRowClass(isActive),
				// The "+" slot's room, and the same 1px off each bar's edge as a pinned project's.
				"border-y border-transparent bg-clip-padding pr-8",
			)}
		>
			<FleetSectionLabel section={section} label={label} counts={counts} />
		</button>
	);
}
