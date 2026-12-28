import { cn } from "@superset/ui/utils";
import type { OpenMark } from "../../../../utils/openMark";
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
	openMark,
	onJump,
}: {
	section: PinnedSection;
	label: string;
	counts: ProjectStageCounts;
	openMark: OpenMark | undefined;
	onJump: () => void;
}) {
	return (
		<button
			type="button"
			tabIndex={-1}
			data-fleet-pinned-section={section}
			data-fleet-open={openMark}
			// The click only scrolls, so the terminal keeps the keyboard.
			onMouseDown={(event) => event.preventDefault()}
			onClick={onJump}
			className={cn(
				"flex shrink-0 items-center",
				fleetSectionRowClass(openMark !== undefined),
				// The same 1px off each bar's edge as a pinned project's.
				"border-y border-transparent bg-clip-padding",
			)}
		>
			<FleetSectionLabel section={section} label={label} counts={counts} />
		</button>
	);
}
