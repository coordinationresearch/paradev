import { LuCheck } from "react-icons/lu";
import { useHotkeyDisplay } from "renderer/hotkeys";
import type { MenuParts } from "renderer/lib/menuParts";
import { useHostWorkspacesReader } from "renderer/routes/_authenticated/providers/HostWorkspacesProvider";
import { useFleetPriority } from "../../hooks/useFleetPriority";
import { type PriorityAction, priorityState } from "../../utils/priority";
import { FleetMarkIcon } from "../FleetMarkIcon";

interface FleetPriorityItemsProps {
	parts: MenuParts;
	workspaceId: string;
}

/** Urgent, Important and Pinned, each checked while it is on. Choosing one again turns it off. */
export function FleetPriorityItems({
	parts,
	workspaceId,
}: FleetPriorityItemsProps) {
	const { Item, Shortcut } = parts;
	const setPriority = useFleetPriority();
	const read = useHostWorkspacesReader();
	const shortcuts: Record<PriorityAction, string> = {
		urgent: useHotkeyDisplay("FLEET_URGENT").text,
		high: useHotkeyDisplay("FLEET_HIGH").text,
		pinned: useHotkeyDisplay("FLEET_PINNED").text,
	};
	const workspace = read().workspaces.find((item) => item.id === workspaceId);
	if (!workspace) return null;
	const { mark, pinned } = priorityState(workspace);

	return (
		<>
			{(
				[
					["urgent", "Urgent", mark === "urgent"],
					["high", "Important", mark === "high"],
					["pinned", "Pinned", pinned],
				] as const
			).map(([action, label, isOn]) => (
				<Item
					key={action}
					onSelect={() => void setPriority(workspaceId, action)}
				>
					<span aria-hidden className={parts.iconClassName}>
						{action === "pinned" ? (
							"📌"
						) : (
							<FleetMarkIcon priority={action} className="size-3.5" />
						)}
					</span>
					{label}
					{isOn && <LuCheck className="size-3.5" aria-label="On" />}
					{shortcuts[action] !== "Unassigned" && (
						<Shortcut>{shortcuts[action]}</Shortcut>
					)}
				</Item>
			))}
		</>
	);
}
