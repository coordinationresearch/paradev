import { cn } from "@superset/ui/utils";
import { useIsLeaving } from "../../utils/leavingRowsContext";
import { readName } from "../../utils/queue";
import { useShownStage } from "../../utils/shownStageContext";
import { FleetMarkIcon } from "../FleetMarkIcon";

/**
 * A session's urgent or important mark, in the space left of its name, so that
 * every row's emoji and title start in one column. At 35%
 * it reads as apart from the session's own emoji. A list
 * with no folders, as in clean mode, shows it only on a row about to leave.
 */
export function FleetRowMark({
	workspaceId,
	name,
}: {
	workspaceId: string;
	name: string;
}) {
	const hasShownStage = useShownStage() !== null;
	const isLeaving = useIsLeaving(workspaceId);
	const { priority } = readName(name);
	if (!priority || (hasShownStage && !isLeaving)) return null;
	return (
		<span
			data-fleet-row-mark=""
			className={cn(
				"absolute inset-y-0 left-0 group-has-[[data-fleet-said]]:top-1 group-has-[[data-fleet-said]]:bottom-auto group-has-[[data-fleet-said]]:h-5 flex w-[30px] items-center justify-end pr-1",
				!hasShownStage && "opacity-35",
			)}
		>
			<FleetMarkIcon priority={priority} className="size-(--fleet-row-mark)" />
		</span>
	);
}
