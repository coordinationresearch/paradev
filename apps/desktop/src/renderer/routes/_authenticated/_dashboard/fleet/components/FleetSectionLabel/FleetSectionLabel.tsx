import { cn } from "@superset/ui/utils";
import type { ComponentProps, ReactNode } from "react";
import type { IconType } from "react-icons";
import { LuHistory, LuListOrdered, LuStar, LuTerminal } from "react-icons/lu";
import type { NumberedSection } from "../../utils/projectNumbers";
import {
	FLEET_ICON_SIZE,
	FLEET_ICON_SLOT_CLASS,
} from "../../utils/sidebarLayout";
import type { ProjectStageCounts } from "../../utils/stageCounts";
import { FleetProjectNumber } from "../FleetProjectNumber";
import { FleetStageCounts } from "../FleetStageCounts";

export const SECTION_ICON: Record<NumberedSection, IconType> = {
	priority: LuStar,
	recent: LuHistory,
	queue: LuListOrdered,
	sessions: LuTerminal,
};

/**
 * What the Priority, Recent, Queue and Sessions headers and One list's headings hold, laid out as a project row is:
 * icon, name and stage counts. While ⌘ is held its number replaces the icon.
 */
export function FleetSectionLabel({
	section,
	icon,
	label,
	counts,
	switches,
	onStage,
	hoverIcon,
}: Pick<ComponentProps<typeof FleetStageCounts>, "switches" | "onStage"> & {
	/** Whose number and icon it has. */
	section?: NumberedSection;
	/** Takes the place of the section's own. */
	icon?: ReactNode;
	label: string;
	counts?: ProjectStageCounts;
	/** What the icon turns into under the pointer or with the keyboard on the row. */
	hoverIcon?: ReactNode;
}) {
	const Icon = section && SECTION_ICON[section];
	return (
		<div className="flex min-w-0 flex-1 items-center gap-1">
			<div
				className={cn(
					"flex shrink-0 items-center justify-center text-muted-foreground",
					FLEET_ICON_SLOT_CLASS,
				)}
			>
				<div
					className={cn(
						"flex items-center justify-center rounded-sm border border-foreground/10 bg-muted",
						FLEET_ICON_SIZE,
						hoverIcon && "group-hover:hidden group-focus-visible:hidden",
					)}
				>
					{icon ?? (Icon && <Icon className="size-3" />)}
				</div>
				{hoverIcon}
				{section && <FleetProjectNumber id={section} />}
			</div>
			<span
				className={cn("truncate", switches && "min-w-8 shrink-[100000] grow")}
			>
				{label}
			</span>
			{counts && counts.total > 0 && (
				<FleetStageCounts
					counts={counts}
					switches={switches}
					onStage={onStage}
					isAlwaysShown={!switches && counts.stages.length === 0}
				/>
			)}
		</div>
	);
}
