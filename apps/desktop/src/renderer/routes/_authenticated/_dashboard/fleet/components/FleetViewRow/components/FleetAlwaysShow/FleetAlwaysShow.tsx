import { useHotkeyDisplay } from "renderer/hotkeys";
import {
	ALWAYS_STAGES,
	type AlwaysStage,
} from "../../../../utils/cleanChoices";
import { useFleetSettings } from "../../../../utils/fleetSettings";
import { STAGE_ICON } from "../../../../utils/queue";
import { ChoiceChip } from "../ChoiceChip";

const NAME: Record<AlwaysStage, string> = {
	done: "Done",
	peek: "Peek",
	running: "Running",
	scheduled: "Scheduled",
	later: "Parked",
};

/** The stages every project shows beside the ones that wait on the user. All shows every stage, so there they do nothing. */
export function FleetAlwaysShow() {
	const isClean = useFleetSettings((state) => state.isClean);
	const always = useFleetSettings((state) => state.cleanChoices.always);
	const toggle = useFleetSettings((state) => state.toggleCleanAlways);
	const { text } = useHotkeyDisplay("FLEET_CLEAN_REST");
	return (
		<fieldset
			disabled={!isClean}
			className="px-2 pb-1.5 transition-opacity disabled:opacity-40"
		>
			<legend className="sr-only">Always show</legend>
			<div
				aria-hidden
				className="flex justify-between pb-1 text-muted-foreground text-xs"
			>
				Always show
				{text !== "Unassigned" && <span>{text} everything</span>}
			</div>
			<div className="grid grid-cols-3 gap-1">
				{ALWAYS_STAGES.map((stage) => (
					<ChoiceChip
						key={stage}
						icon={STAGE_ICON[stage]}
						label={NAME[stage]}
						isOn={always.includes(stage)}
						onClick={() => toggle(stage)}
					/>
				))}
			</div>
		</fieldset>
	);
}
