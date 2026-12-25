import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import type { IconType } from "react-icons";
import { LuStar, LuTerminal } from "react-icons/lu";
import type { PinnedSection } from "../../utils/pinnedHeaders";
import type { ProjectStageCounts } from "../../utils/stageCounts";
import { FleetStageCounts } from "../FleetStageCounts";

const ICON: Record<PinnedSection, IconType> = {
	priority: LuStar,
	sessions: LuTerminal,
};

/**
 * What the Priority and Sessions headers hold, laid out as a project row is:
 * icon, name and stage counts.
 */
export function FleetSectionLabel({
	section,
	label,
	counts,
	hoverIcon,
}: {
	section: PinnedSection;
	label: string;
	counts?: ProjectStageCounts;
	/** What the icon turns into under the pointer or with the keyboard on the row. */
	hoverIcon?: ReactNode;
}) {
	const Icon = ICON[section];
	return (
		<div className="flex min-w-0 flex-1 items-center gap-2">
			<div className="flex size-4 shrink-0 items-center justify-center text-muted-foreground">
				<div
					className={cn(
						"flex size-4 items-center justify-center rounded-sm border border-foreground/10 bg-muted",
						hoverIcon && "group-hover:hidden group-focus-visible:hidden",
					)}
				>
					<Icon className="size-2.5" />
				</div>
				{hoverIcon}
			</div>
			<span className="truncate">{label}</span>
			{counts && counts.total > 0 && <FleetStageCounts counts={counts} />}
		</div>
	);
}
