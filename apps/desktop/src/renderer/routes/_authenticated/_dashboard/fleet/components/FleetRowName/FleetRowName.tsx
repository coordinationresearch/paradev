import { cn } from "@superset/ui/utils";
import { MarqueeText } from "renderer/components/MarqueeText";
import { FOLDER_ICON } from "../../utils/orderSidebar";
import { usePriorityRow } from "../../utils/priorityRowContext";
import { readName, splitIcons, splitMark } from "../../utils/queue";
import { shortTag, splitTag } from "../../utils/rowName";
import { useShownStage } from "../../utils/shownStageContext";
import { FleetMarkIcon } from "../FleetMarkIcon";
import { FleetRowTime } from "../FleetRowTime";
import { FleetRowFinish } from "./components/FleetRowFinish";

interface FleetRowNameProps {
	name: string;
	prefix?: string;
	className?: string;
	forceActive?: boolean;
	/** For a name outside the sidebar, where no hover card opens. */
	tooltip?: boolean;
	/** For a name outside the sidebar, where no column holds the time. */
	withTime?: boolean;
	/** For a row that draws `FleetRowIcons` before its name. */
	withoutIcons?: boolean;
}

/**
 * A workspace row's name without the stage hook's tag, whose time has a column
 * of its own at the row's right edge, as on the iPhone (`FleetRowTimeColumn`).
 * Takes `WorkspaceNameMarquee`'s props and keeps its
 * marquee on the label.
 *
 * A sidebar row leaves out the finish time ("done in ~50m"),
 * which the hover card has. Outside the sidebar it follows the time where both
 * fit, with no measuring: the line wraps onto a second line that is clipped, so
 * a part that doesn't fit wraps out of sight whole.
 * The 6px pull to the left puts the name 2px after the status slot.
 *
 * A row in Priority, Recent or Queue has its stage before the name, in place of
 * any stage icon the name starts with. In Priority the mark is on the
 * project's icon instead (`FleetPriorityMark`). A row in a folder has both in
 * the space left of its name (`FleetRowIcons`). Outside the sidebar the mark
 * is before the name.
 */
export function FleetRowName({
	name,
	prefix,
	className,
	forceActive,
	tooltip = false,
	withTime = false,
	withoutIcons = false,
}: FleetRowNameProps) {
	const isPriorityRow = usePriorityRow() !== null;
	const shownStage = useShownStage();
	const stage = withoutIcons ? null : shownStage;
	const { label, tag } = splitTag(withoutIcons ? splitIcons(name).rest : name);
	const isBare = stage !== null || isPriorityRow;
	const own = splitMark(label);
	const mark = isBare ? null : own.priority;
	const shown = isBare ? readName(name).title : own.rest;
	const { head, finish, tone } = shortTag(tag);
	const title = prefix ? `${prefix}/${name}` : name;
	return (
		<span
			data-fleet-row-name=""
			title={tooltip ? title : undefined}
			className={cn(
				"-ml-1.5 flex h-[18px] min-w-0 flex-wrap content-start overflow-hidden",
				!withTime && "flex-1",
				className,
			)}
		>
			<span className="flex h-[18px] min-w-0 max-w-full items-center">
				{stage && (
					<span data-fleet-stage="" className="mr-1 shrink-0 text-[11px]">
						{FOLDER_ICON[stage]}
					</span>
				)}
				{mark && <FleetMarkIcon priority={mark} className="mr-1" />}
				<MarqueeText
					title={title}
					tooltip={tooltip}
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
				{withTime && (
					<FleetRowTime head={head} tone={tone} className="ml-1.5" />
				)}
			</span>
			{withTime && finish && <FleetRowFinish tag={tag} finish={finish} />}
		</span>
	);
}
