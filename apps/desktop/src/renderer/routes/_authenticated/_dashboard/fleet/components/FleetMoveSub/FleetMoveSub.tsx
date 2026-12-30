import { cn } from "@superset/ui/utils";
import { LuArrowRightLeft } from "react-icons/lu";
import type { MenuParts } from "renderer/lib/menuParts";
import { FleetMoveItems } from "../FleetMoveItems";

interface FleetMoveSubProps {
	parts: MenuParts;
	workspaceId: string;
}

/**
 * Moves the session to another Mac, hands it to the other agent where it is
 *, or carries it on in another project. Fleet's move command does both, so /move in the chat and
 * this menu refuse the same things.
 */
export function FleetMoveSub({ parts, workspaceId }: FleetMoveSubProps) {
	const { Sub, SubTrigger, SubContent } = parts;
	return (
		<Sub>
			<SubTrigger>
				<LuArrowRightLeft className={cn("size-4", parts.iconClassName)} />
				Move session to
			</SubTrigger>
			<SubContent className="min-w-40 max-w-72">
				<FleetMoveItems parts={parts} workspaceId={workspaceId} />
			</SubContent>
		</Sub>
	);
}
