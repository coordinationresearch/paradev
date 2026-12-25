import { cn } from "@superset/ui/utils";
import type { ComponentProps, MouseEvent } from "react";
import {
	type CountedStage,
	describeStageCounts,
	type ProjectStageCounts,
} from "../../utils/stageCounts";

/**
 * A project's counts as its row draws them, "✋2 🔥1 👀3", or its total in
 * brackets where no workspace has a stage. Each count is a button when
 * `onStage` is given.
 */
export function FleetStageCounts({
	counts,
	onStage,
	...props
}: ComponentProps<"span"> & {
	counts: ProjectStageCounts;
	onStage?: (event: MouseEvent, stage: CountedStage) => void;
}) {
	return (
		<span
			title={describeStageCounts(counts)}
			className={cn(
				"ml-1.5 flex h-4 shrink-[100000] flex-wrap gap-x-1.5 overflow-hidden font-normal text-[11px] text-muted-foreground leading-4 tabular-nums",
				counts.stages.length > 1 ? "min-w-14" : "min-w-7",
			)}
			{...props}
		>
			{counts.stages.length === 0 ? (
				<span>({counts.total})</span>
			) : (
				counts.stages.map(({ stage, icon, count, marked }) => {
					const isMarked = marked > 0 && "font-bold text-foreground";
					return onStage ? (
						<button
							type="button"
							key={stage}
							data-fleet-stage={stage}
							onClick={(event) => onStage(event, stage)}
							onDoubleClick={(event) => event.stopPropagation()}
							onKeyDown={(event) => event.stopPropagation()}
							className={cn("rounded-sm hover:text-foreground", isMarked)}
						>
							{icon}
							{count}
						</button>
					) : (
						<span key={stage} className={cn(isMarked)}>
							{icon}
							{count}
						</span>
					);
				})
			)}
		</span>
	);
}
