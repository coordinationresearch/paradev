import {
	SIDEBAR_SECTIONS,
	type SidebarSection,
	sidebarView,
	useFleetSettings,
} from "../../../../utils/fleetSettings";
import { SECTION_ICON } from "../../../FleetSectionLabel";
import { ChoiceChip } from "../ChoiceChip";

const NAME: Record<SidebarSection, string> = {
	recent: "Recent",
	queue: "Queue",
};

/** The sections under Priority, chosen for each view on its own. One list is the queue, so there Queue stays on. */
export function FleetSections() {
	const view = useFleetSettings(sidebarView);
	const shown = useFleetSettings((state) => state.sections[view]);
	const toggle = useFleetSettings((state) => state.toggleSection);
	return (
		<fieldset className="px-2 pb-1.5">
			<legend className="sr-only">Sections</legend>
			<div aria-hidden className="pb-1 text-muted-foreground text-xs">
				Sections
			</div>
			<div className="grid grid-cols-3 gap-1">
				{SIDEBAR_SECTIONS.map((section) => {
					const Icon = SECTION_ICON[section];
					return (
						<ChoiceChip
							key={section}
							icon={<Icon className="size-3" />}
							label={NAME[section]}
							isOn={shown.includes(section)}
							isDisabled={view === "list" && section === "queue"}
							onClick={() => toggle(section)}
						/>
					);
				})}
			</div>
		</fieldset>
	);
}
