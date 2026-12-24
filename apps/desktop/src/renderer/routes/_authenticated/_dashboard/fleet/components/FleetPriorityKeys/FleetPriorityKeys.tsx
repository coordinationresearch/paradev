import { useHotkey } from "renderer/hotkeys";
import { useFleetPriority } from "../../hooks/useFleetPriority";
import type { PriorityAction } from "../../utils/priority";

/** ⌘⌥U, ⌘⌥S and ⌘⌥P set the open workspace's priority from any pane. */
export function FleetPriorityKeys({
	workspaceId,
}: {
	workspaceId: string | null;
}) {
	const setPriority = useFleetPriority();
	const press = (action: PriorityAction) => (event: KeyboardEvent) => {
		if (workspaceId && !event.repeat) void setPriority(workspaceId, action);
	};
	const options = { enabled: workspaceId !== null };
	useHotkey("FLEET_URGENT", press("urgent"), options);
	useHotkey("FLEET_HIGH", press("high"), options);
	useHotkey("FLEET_PINNED", press("pinned"), options);
	return null;
}
