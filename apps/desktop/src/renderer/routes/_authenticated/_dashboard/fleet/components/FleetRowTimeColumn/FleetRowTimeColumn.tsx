import { formatAge } from "@superset/i18n/format";
import { cn } from "@superset/ui/utils";
import { shortTag, splitTag } from "../../utils/rowName";
import {
	FLEET_BUTTONS_HIDE_TYPE,
	FLEET_TIME_CELL,
} from "../../utils/sidebarLayout";
import { useWorkingSince } from "../../utils/workingSinceContext";
import { FleetRowTime } from "../FleetRowTime";

/**
 * A row's time in a column at its right edge, apart from the name, as on the
 * iPhone. A working session in Recent with no time in its
 * name shows how long ago the user wrote to it.
 */
export function FleetRowTimeColumn({
	name,
	isLast = false,
	givesWay = false,
}: {
	name: string;
	/** The row has nothing after its time, so the time keeps the archive button's width free. */
	isLast?: boolean;
	/** With `isLast`: hovering puts the archive button in the time's place. */
	givesWay?: boolean;
}) {
	const working = useWorkingSince();
	const { head, tone } = shortTag(splitTag(name).tag);
	const time = (
		<FleetRowTime
			head={head || (working ? formatAge(working.at, working.now) : "")}
			tone={tone}
			className="text-[13px] leading-tight"
		/>
	);
	if (!isLast) return time;
	return (
		<span className={cn(FLEET_TIME_CELL, givesWay && FLEET_BUTTONS_HIDE_TYPE)}>
			{time}
		</span>
	);
}
