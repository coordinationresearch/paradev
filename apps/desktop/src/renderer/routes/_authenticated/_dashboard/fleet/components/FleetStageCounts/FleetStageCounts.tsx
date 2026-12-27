import { cn } from "@superset/ui/utils";
import type { ComponentProps, MouseEvent } from "react";
import {
	type CountedStage,
	describeStageCounts,
	type ProjectStageCounts,
} from "../../utils/stageCounts";

/**
 * A project's counts as its row draws them, "✋2 🔥1 👀3", or its total
 * where no workspace has a stage. Each count is a button when
 * `onStage` is given.
 *
 * They end where the rows' times end, emoji and numbers alike at 70%.
 * A row's "+" goes before them, so none moves as the user points at it.
 */
export function FleetStageCounts({
	counts,
	onStage,
	...props
}: ComponentProps<"span"> & {
	counts: ProjectStageCounts;
	onStage?: (event: MouseEvent, stage: CountedStage) => void;
}) {
	const { stages } = counts;
	return (
		<span
			title={describeStageCounts(counts)}
			className={cn(
				"mr-1 ml-auto flex h-4 shrink-[100000] flex-wrap justify-end gap-x-1.5 overflow-hidden font-normal text-[11px] text-foreground leading-4 tabular-nums *:opacity-70",
				stages.length > 1 ? "min-w-14" : "min-w-7",
			)}
			{...props}
		>
			{stages.length === 0 ? (
				<span>{counts.total}</span>
			) : (
				stages.map(({ stage, icon, count, marked }) => {
					const isMarked = marked > 0 && "font-bold";
					return onStage ? (
						<button
							type="button"
							key={stage}
							data-fleet-stage={stage}
							onClick={(event) => onStage(event, stage)}
							onDoubleClick={(event) => event.stopPropagation()}
							onKeyDown={(event) => event.stopPropagation()}
							className={cn("rounded-sm hover:opacity-100", isMarked)}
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
