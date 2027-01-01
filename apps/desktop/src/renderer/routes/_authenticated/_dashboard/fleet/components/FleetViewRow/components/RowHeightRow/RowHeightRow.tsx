import { ToggleGroup, ToggleGroupItem } from "@superset/ui/toggle-group";
import { useFleetSettings } from "../../../../utils/fleetSettings";
import {
	ROW_HEIGHT_NAMES,
	ROW_HEIGHTS,
	type RowHeight,
} from "../../../../utils/rowHeights";

/** The sidebar's row height, which Settings, Fleet has too. */
export function RowHeightRow() {
	const rowHeight = useFleetSettings((state) => state.rowHeight);
	const setRowHeight = useFleetSettings((state) => state.setRowHeight);
	return (
		<div className="flex h-7 items-center justify-between gap-2 px-2 text-[13px]">
			<span id="fleet-view-row-height" className="whitespace-nowrap">
				Row height
			</span>
			<ToggleGroup
				type="single"
				aria-labelledby="fleet-view-row-height"
				value={rowHeight}
				// A press on the chosen one gives "".
				onValueChange={(picked) => {
					if (picked) setRowHeight(picked as RowHeight);
				}}
				className="rounded-full bg-foreground/10"
			>
				{ROW_HEIGHTS.map((each) => (
					<ToggleGroupItem
						key={each}
						value={each}
						className="h-5.5 min-w-0 rounded-full! px-2 font-normal text-[11px] text-muted-foreground hover:bg-transparent hover:text-foreground data-[state=on]:bg-fill-selected data-[state=on]:text-foreground"
					>
						{ROW_HEIGHT_NAMES[each]}
					</ToggleGroupItem>
				))}
			</ToggleGroup>
		</div>
	);
}
