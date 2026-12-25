import { LuFlag } from "react-icons/lu";
import type { MenuParts } from "renderer/lib/menuParts";
import { FleetPriorityItems } from "../FleetPriorityItems";

interface FleetPrioritySubProps {
	parts: MenuParts;
	workspaceId: string;
}

/** Urgent, Important and Pinned, as a submenu of the right-click menu and the workspace's ⋯ menu. */
export function FleetPrioritySub({
	parts,
	workspaceId,
}: FleetPrioritySubProps) {
	const { Sub, SubTrigger, SubContent } = parts;
	return (
		<Sub>
			<SubTrigger>
				<LuFlag className={`size-4 ${parts.iconClassName}`} />
				Priority
			</SubTrigger>
			<SubContent className="min-w-44">
				<FleetPriorityItems parts={parts} workspaceId={workspaceId} />
			</SubContent>
		</Sub>
	);
}
