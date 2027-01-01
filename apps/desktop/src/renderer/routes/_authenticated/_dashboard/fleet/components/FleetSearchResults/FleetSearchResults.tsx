import { CommandGroup } from "@superset/ui/command";
import type { FleetSearch } from "../../hooks/useFleetSearch";
import { useGridSwapStore } from "../../utils/gridSwap";
import { FleetSearchSection } from "../FleetSearchSection";
import { FleetSwapNewRow } from "../FleetSwapNewRow";

/** The sessions ⌘K found by name, or the ones it found by anything else. */
export function FleetSearchResults({
	search: { text, named, rest, hidden },
	part,
}: {
	search: FleetSearch;
	part: "named" | "rest";
}) {
	const isSwapping = useGridSwapStore((state) => state.isOn);
	const isNamed = part === "named";
	let from = isNamed
		? 0
		: named.reduce((count, { rows }) => count + rows.length, 0);
	const sections = (isNamed ? named : rest).map((section) => {
		const start = from;
		from += section.rows.length;
		return (
			<FleetSearchSection
				key={section.id}
				heading={section.heading}
				rows={section.rows}
				from={start}
				query={text}
				detail={section.detail}
			/>
		);
	});
	return (
		<>
			{sections}
			{!isNamed && isSwapping && (from > 0 || !text) && (
				<CommandGroup>
					<FleetSwapNewRow />
				</CommandGroup>
			)}
			{!isNamed && hidden > 0 && (
				<p className="px-5 pb-2 text-muted-foreground text-xs">
					{hidden} more. Type to narrow the list.
				</p>
			)}
		</>
	);
}
