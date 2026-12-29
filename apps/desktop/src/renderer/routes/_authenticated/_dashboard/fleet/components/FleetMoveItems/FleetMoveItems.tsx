import { cn } from "@superset/ui/utils";
import type { MenuParts } from "renderer/lib/menuParts";
import { useMoveChoices } from "../../hooks/useMoveChoices";
import { FleetMoveIcon } from "../FleetMoveIcon";

interface FleetMoveItemsProps {
	parts: MenuParts;
	workspaceId: string;
}

/** The Macs a session can go to, then the agents that can take it over where it is. */
export function FleetMoveItems({ parts, workspaceId }: FleetMoveItemsProps) {
	const { Item, Separator } = parts;
	const icon = cn("shrink-0", parts.iconClassName);
	const choices = useMoveChoices(workspaceId);
	if (!choices) return null;
	const { macs, agents, moveTo } = choices;

	return (
		<>
			{macs.map((mac) => (
				<Item key={mac.key} onSelect={() => moveTo(mac)}>
					<span className={icon}>
						<FleetMoveIcon image={mac.image} />
					</span>
					{mac.name}
				</Item>
			))}
			{macs.length > 0 && <Separator />}
			{agents.map((agent) => (
				<Item key={agent.key} onSelect={() => moveTo(agent)}>
					<span className={icon}>
						<FleetMoveIcon />
					</span>
					{agent.name}
				</Item>
			))}
		</>
	);
}
