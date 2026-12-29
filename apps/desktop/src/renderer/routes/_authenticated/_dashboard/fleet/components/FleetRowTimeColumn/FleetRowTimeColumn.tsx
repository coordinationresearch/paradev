import { formatAge, formatHours } from "@superset/i18n/format";
import { cn } from "@superset/ui/utils";
import { shortTag, splitTag } from "../../utils/rowName";
import {
	FLEET_BUTTONS_HIDE_TYPE,
	FLEET_TIME_CELL,
} from "../../utils/sidebarLayout";
import { useWorkingSince } from "../../utils/workingSinceContext";
import { FleetRowTime } from "../FleetRowTime";

const HOUR_MS = 60 * 60_000;

function ageText(at: number, now: number): string {
	const elapsed = now - at;
	return elapsed >= HOUR_MS && elapsed < 24 * HOUR_MS
		? formatHours(elapsed / 60_000)
		: formatAge(at, now);
}

/**
 * A row's time in a column at its right edge, apart from the name, as on the
 * iPhone. A working session in Recent with no time in its
 * name shows how long ago the user wrote to it. The text has 70% of the name's
 * opacity.
 */
export function FleetRowTimeColumn({
	name,
	isLast = false,
	givesWay = false,
	isNameBright = false,
}: {
	name: string;
	/** The row has nothing after its time, so the time keeps the archive button's width free. */
	isLast?: boolean;
	/** With `isLast`: hovering puts the archive button in the time's place. */
	givesWay?: boolean;
	/** The name is at full opacity, as on the open row, and not at its usual 80%. */
	isNameBright?: boolean;
}) {
	const working = useWorkingSince();
	const { head, tone } = shortTag(splitTag(name).tag);
	const time = (
		<FleetRowTime
			head={head || (working ? ageText(working.at, working.now) : "")}
			tone={tone}
			className={cn(
				"text-[13px] leading-tight",
				isNameBright ? "opacity-70" : "opacity-56",
				tone === "waited" && "text-foreground",
			)}
		/>
	);
	if (!isLast) return time;
	return (
		<span
			data-fleet-time-cell=""
			className={cn(FLEET_TIME_CELL, givesWay && FLEET_BUTTONS_HIDE_TYPE)}
		>
			{time}
		</span>
	);
}
