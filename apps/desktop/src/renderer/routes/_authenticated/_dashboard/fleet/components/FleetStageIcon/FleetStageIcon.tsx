import { cn } from "@superset/ui/utils";
import { FOLDER_ICON, type FolderStage } from "../../utils/orderSidebar";

/** A session's stage beside its name, outside the sidebar's columns. */
export function FleetStageIcon({
	stage,
	className,
}: {
	stage: FolderStage | null;
	className?: string;
}) {
	if (!stage) return null;
	return (
		<span data-fleet-stage={stage} className={cn("shrink-0", className)}>
			{FOLDER_ICON[stage]}
		</span>
	);
}
