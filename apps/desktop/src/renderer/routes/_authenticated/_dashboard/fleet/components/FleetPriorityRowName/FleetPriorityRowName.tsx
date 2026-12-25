import { useLingui } from "@lingui/react/macro";
import { cn } from "@superset/ui/utils";
import { MarqueeText } from "renderer/components/MarqueeText";
import { ProjectThumbnail } from "renderer/routes/_authenticated/components/ProjectThumbnail";
import { FOLDER_ICON } from "../../utils/orderSidebar";
import type { PriorityRow } from "../../utils/priorityRows";
import { readName } from "../../utils/queue";
import { shortTag } from "../../utils/rowName";

/**
 * A Priority row's name on two lines: the mark in a column
 * of its own and the name at full width, then the project, stage and time. The
 * second line cuts the project first and drops the finish time whole. It runs
 * under the Mac icon and the hover buttons, so hovering moves nothing on it.
 */
export function FleetPriorityRowName({
	name,
	row,
	className,
	forceActive,
}: {
	name: string;
	row: PriorityRow;
	className?: string;
	forceActive?: boolean;
}) {
	const { t } = useLingui();
	const { priority, title, tag } = readName(name);
	const { head, finish } = shortTag(tag);
	const projectName = row.projectName ?? t({ message: "Session" });
	const stageIcon = row.stage ? FOLDER_ICON[row.stage] : null;
	return (
		<div
			data-fleet-row-name=""
			title={name}
			className={cn("-ml-1.5 flex min-w-0 flex-1", className)}
		>
			<span
				data-fleet-mark=""
				className="mr-1 w-[18px] shrink-0 text-[12px] leading-[17px]"
			>
				{priority === "urgent" ? "🚨" : "⭐"}
			</span>
			<div className="min-w-0 flex-1">
				<div data-fleet-title="" className="flex h-[17px] items-center">
					<MarqueeText
						title={name}
						forceActive={forceActive}
						className="min-w-0"
					>
						{title}
					</MarqueeText>
				</div>
				<div
					data-fleet-detail=""
					className="flex h-[15px] w-[calc(100cqw-16px)] flex-wrap content-start overflow-hidden text-[11px] leading-[15px] text-muted-foreground"
				>
					<div className="flex h-[15px] min-w-0 max-w-full items-center gap-[5px]">
						<ProjectThumbnail
							projectName={projectName}
							iconUrl={row.projectIconUrl}
							className="size-3 shrink-0 text-[7px]"
						/>
						<span className="min-w-0 truncate">{projectName}</span>
						{stageIcon && (
							<span
								data-fleet-stage=""
								className="ml-[3px] shrink-0 text-[10px]"
							>
								{stageIcon}
							</span>
						)}
						{head && (
							<span
								data-fleet-tag=""
								className="shrink-0 whitespace-nowrap tabular-nums"
							>
								{head}
							</span>
						)}
					</div>
					{finish && (
						<span
							data-fleet-finish=""
							className="ml-1 flex h-[15px] shrink-0 items-center whitespace-nowrap tabular-nums"
						>
							{finish}
						</span>
					)}
				</div>
			</div>
		</div>
	);
}
