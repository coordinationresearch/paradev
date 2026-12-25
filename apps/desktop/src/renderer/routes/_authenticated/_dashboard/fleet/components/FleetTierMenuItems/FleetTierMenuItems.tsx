import { ContextMenuItem } from "@superset/ui/context-menu";
import { LuArrowUp, LuMoon } from "react-icons/lu";
import { useFleetProjectTiers } from "../../hooks/useFleetProjectTiers";
import { FLEET_HIDDEN, FLEET_INACTIVE } from "../../utils/projectTiers";

const PROJECTS_LABEL = "Move to Projects";
const INACTIVE_LABEL = "Move to Inactive";

/** The project menu's ways between tiers; "Hide from Sidebar" is upstream's. */
export function FleetTierMenuItems({
	projectId,
	groupId,
}: {
	projectId: string;
	groupId: string | null;
}) {
	const { moveToTier } = useFleetProjectTiers();
	const isInactive = groupId === FLEET_INACTIVE;
	return (
		<>
			{(isInactive || groupId === FLEET_HIDDEN) && (
				<ContextMenuItem onSelect={() => moveToTier(projectId, null)}>
					<LuArrowUp className="size-4 mr-2" />
					{PROJECTS_LABEL}
				</ContextMenuItem>
			)}
			{!isInactive && (
				<ContextMenuItem onSelect={() => moveToTier(projectId, FLEET_INACTIVE)}>
					<LuMoon className="size-4 mr-2" />
					{INACTIVE_LABEL}
				</ContextMenuItem>
			)}
		</>
	);
}
