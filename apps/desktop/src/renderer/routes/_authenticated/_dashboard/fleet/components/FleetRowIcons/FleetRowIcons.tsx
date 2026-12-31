import { cn } from "@superset/ui/utils";
import { useIsLeaving } from "../../utils/leavingRowsContext";
import { FOLDER_ICON } from "../../utils/orderSidebar";
import { splitIcons } from "../../utils/queue";
import { useShownStage } from "../../utils/shownStageContext";
import { FleetMarkIcon } from "../FleetMarkIcon";

/**
 * The mark and stage icon that the stage hook puts before a session's own
 * emoji, in the space left of its name, so that every row's emoji and title
 * start in one column. At 35% they read as apart from the
 * session's own emoji. In a list with no folder to say the
 * stage, as in clean mode, the stage is there at full strength, and so it is
 * on a row about to leave its folder.
 */
export function FleetRowIcons({
	workspaceId,
	name,
}: {
	workspaceId: string;
	name: string;
}) {
	const stage = useShownStage();
	const isLeaving = useIsLeaving(workspaceId);
	const own = splitIcons(name);
	const mark = stage && !isLeaving ? null : own.priority;
	const icon = stage ? FOLDER_ICON[stage] : own.stage;
	if (!mark && !icon) return null;
	return (
		<span
			data-fleet-icons=""
			className={cn(
				"absolute inset-y-0 left-0 flex w-[30px] items-center justify-end text-[11px]",
				stage ? "pr-1" : "pr-px opacity-35",
			)}
		>
			{mark && (
				<span className="flex w-[13px] shrink-0 justify-center">
					<FleetMarkIcon priority={mark} />
				</span>
			)}
			{icon && (
				<span className="flex w-[13px] shrink-0 justify-center">{icon}</span>
			)}
		</span>
	);
}
