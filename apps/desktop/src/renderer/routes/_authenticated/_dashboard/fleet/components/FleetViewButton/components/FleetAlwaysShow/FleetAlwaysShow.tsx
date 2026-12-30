import { cn } from "@superset/ui/utils";
import { useHotkeyDisplay } from "renderer/hotkeys";
import {
	ALWAYS_STAGES,
	type AlwaysStage,
} from "../../../../utils/cleanChoices";
import { useFleetSettings } from "../../../../utils/fleetSettings";
import { STAGE_ICON } from "../../../../utils/queue";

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
				{ALWAYS_STAGES.map((stage) => {
					const isShown = always.includes(stage);
					return (
						<button
							key={stage}
							type="button"
							aria-pressed={isShown}
							aria-label={NAME[stage]}
							onClick={() => toggle(stage)}
							className={cn(
								"flex h-7 items-center justify-center gap-1 rounded-md border text-[11px] transition-colors",
								isShown
									? "border-transparent bg-fill-selected text-foreground"
									: "border-border text-muted-foreground enabled:hover:bg-fill-hover",
							)}
						>
							<span className={cn(!isShown && "opacity-50")}>
								{STAGE_ICON[stage]}
							</span>
							{NAME[stage]}
						</button>
					);
				})}
			</div>
		</fieldset>
	);
}
