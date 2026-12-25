import { cn } from "@superset/ui/utils";
import { MarqueeText } from "renderer/components/MarqueeText";
import { usePriorityRow } from "../../utils/priorityRowContext";
import { readName, STAGE_ICON } from "../../utils/queue";
import { useQueueStage } from "../../utils/queueStageContext";
import { shortTag, splitTag } from "../../utils/rowName";
import { FleetPriorityRowName } from "../FleetPriorityRowName";

interface FleetRowNameProps {
	name: string;
	prefix?: string;
	className?: string;
	forceActive?: boolean;
}

/**
 * A workspace row's name with the stage hook's tag drawn apart from it, so a
 * narrow row cuts the label and never the tag. Takes
 * `WorkspaceNameMarquee`'s props and keeps its marquee on the label.
 *
 * The finish time ("· done ~7:00") shows only where the label, the tag and
 * the finish time all fit, with no measuring: the line wraps onto a second
 * line that is clipped, so a part that doesn't fit wraps out of sight whole.
 * The 6px pull to the left puts the name 2px after the status slot.
 *
 * A row in Priority draws its name on two lines instead. One in Queue has its
 * stage before the name, in place of any stage icon the name starts with.
 */
export function FleetRowName({
	name,
	prefix,
	className,
	forceActive,
}: FleetRowNameProps) {
	const priorityRow = usePriorityRow();
	const queueStage = useQueueStage();
	if (priorityRow)
		return (
			<FleetPriorityRowName
				name={name}
				row={priorityRow}
				className={className}
				forceActive={forceActive}
			/>
		);
	const { label, tag } = splitTag(name);
	const shown = queueStage ? readName(name).title : label;
	const { head, finish } = shortTag(tag);
	const title = prefix ? `${prefix}/${name}` : name;
	return (
		<span
			data-fleet-row-name=""
			title={title}
			className={cn(
				"-ml-1.5 flex h-[18px] min-w-0 flex-wrap content-start overflow-hidden",
				className,
			)}
		>
			<span className="flex h-[18px] min-w-0 max-w-full items-center">
				{queueStage && (
					<span data-fleet-stage="" className="mr-1 shrink-0 text-[11px]">
						{STAGE_ICON[queueStage]}
					</span>
				)}
				<MarqueeText
					title={title}
					forceActive={forceActive}
					className="min-w-0"
				>
					{prefix && (
						<span
							data-fleet-row-prefix=""
							className="text-muted-foreground"
						>{`${prefix}/`}</span>
					)}
					{shown}
				</MarqueeText>
				{head && (
					<span
						data-fleet-tag=""
						className="ml-1 shrink-0 whitespace-nowrap tabular-nums"
					>
						{head}
					</span>
				)}
			</span>
			{finish && (
				<span
					data-fleet-finish=""
					className="ml-1 flex h-[18px] shrink-0 items-center whitespace-nowrap tabular-nums"
				>
					{finish}
				</span>
			)}
		</span>
	);
}
