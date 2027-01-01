import { Label } from "@superset/ui/label";
import { Switch } from "@superset/ui/switch";
import { useFleetSettings } from "renderer/routes/_authenticated/_dashboard/fleet/utils/fleetSettings";
import {
	ROW_HEIGHT_NAMES,
	ROW_HEIGHTS,
	type RowHeight,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/rowHeights";
import {
	TRANSLUCENCIES,
	TRANSLUCENCY_NAMES,
	type Translucency,
} from "renderer/routes/_authenticated/_dashboard/fleet/utils/translucency";
import { HighlightText } from "renderer/routes/_authenticated/settings/components/HighlightText";
import { useSettingsSearchQuery } from "renderer/stores/settings-state";
import {
	isItemVisible,
	SETTING_ITEM_ID,
	type SettingItemId,
} from "../../../utils/settings-search";
import { FleetChoice } from "./components/FleetChoice";

/** What only this fork has to set. Each switch is kept on this Mac. */
export function FleetSettings({
	visibleItems,
}: {
	visibleItems?: SettingItemId[] | null;
}) {
	const searchQuery = useSettingsSearchQuery();
	const showsMacs = useFleetSettings((state) => state.showsMacs);
	const setShowsMacs = useFleetSettings((state) => state.setShowsMacs);
	const rowHeight = useFleetSettings((state) => state.rowHeight);
	const setRowHeight = useFleetSettings((state) => state.setRowHeight);
	const translucency = useFleetSettings((state) => state.translucency);
	const setTranslucency = useFleetSettings((state) => state.setTranslucency);

	return (
		<div className="p-6 max-w-4xl w-full mx-auto">
			<div className="mb-8">
				<h2 className="text-xl font-semibold">Fleet</h2>
				<p className="text-sm text-muted-foreground mt-1">
					Settings only ParaFleet has.
				</p>
			</div>

			<div className="space-y-6">
				{isItemVisible(SETTING_ITEM_ID.FLEET_TRANSLUCENCY, visibleItems) && (
					<FleetChoice<Translucency>
						id="fleet-translucency"
						title="Translucency"
						description="How much of the desktop shows through the sidebar. Max shows it through everything."
						choices={TRANSLUCENCIES}
						names={TRANSLUCENCY_NAMES}
						value={translucency}
						onPick={setTranslucency}
					/>
				)}
				{isItemVisible(SETTING_ITEM_ID.FLEET_ROW_HEIGHT, visibleItems) && (
					<FleetChoice<RowHeight>
						id="fleet-row-height"
						title="Sidebar row height"
						description="How tall the sessions and projects in the sidebar are. Detailed adds what each session last asked or reported."
						choices={ROW_HEIGHTS}
						names={ROW_HEIGHT_NAMES}
						value={rowHeight}
						onPick={setRowHeight}
					/>
				)}
				{isItemVisible(SETTING_ITEM_ID.FLEET_ROW_MACS, visibleItems) && (
					<div className="flex items-center justify-between gap-6">
						<div className="min-w-0 flex-1 space-y-0.5">
							<Label htmlFor="fleet-row-macs" className="text-sm font-medium">
								<HighlightText
									text="Show each session's Mac"
									query={searchQuery}
								/>
							</Label>
							<p className="text-xs text-muted-foreground">
								<HighlightText
									text="Show an icon on each session in the sidebar that runs on another Mac."
									query={searchQuery}
								/>
							</p>
						</div>
						<Switch
							id="fleet-row-macs"
							checked={showsMacs}
							onCheckedChange={setShowsMacs}
						/>
					</div>
				)}
			</div>
		</div>
	);
}
