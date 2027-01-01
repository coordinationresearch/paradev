import { cn } from "@superset/ui/utils";
import { readName } from "../../utils/queue";
import { useShownStage } from "../../utils/shownStageContext";
import {
	FLEET_BUTTONS_HIDE_TYPE,
	FLEET_STAGE_SLOT,
} from "../../utils/sidebarLayout";
import { FleetStageIcon } from "../FleetStageIcon";

/**
 * A sidebar row's stage, in a column at its right edge. In a folder, which says
 * the stage too, it is at 35%.
 */
export function FleetRowStage({
	name,
	givesWay = false,
}: {
	name: string;
	/** Hovering puts the archive button here. */
	givesWay?: boolean;
}) {
	const shown = useShownStage();
	return (
		<span
			data-fleet-stage-slot=""
			className={cn(FLEET_STAGE_SLOT, givesWay && FLEET_BUTTONS_HIDE_TYPE)}
		>
			<FleetStageIcon
				stage={shown ?? readName(name).stage}
				className={cn("text-(length:--fleet-row-mark)", !shown && "opacity-35")}
			/>
		</span>
	);
}
