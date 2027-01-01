import { cn } from "@superset/ui/utils";
import type { ComponentProps, MouseEvent } from "react";
import type { FolderStage } from "../../utils/orderSidebar";
import {
	describeStageCounts,
	type HeaderStage,
	type ProjectStageCounts,
} from "../../utils/stageCounts";

/**
 * A project's counts as its row draws them, "✋2 🔥1 👀3", or its total
 * where no workspace has a stage. Each count is a button when
 * `onStage` is given.
 *
 * They end where the rows' times end, emoji and numbers alike at 70%.
 * A row's "+" goes before them, so none moves as the user points at it.
 *
 * With `switches`, in clean mode, a count is bright while its stage's rows show
 * and dim while they're folded, as tall as its row to press, and the name gives
 * way first. A stage with no switch has every row in Priority. All seven
 * counts stand closer together, so the name keeps 48px beside them and the "+".
 *
 * They show only while the pointer or the keyboard is on their header, which is
 * the `group` around them, and fade in and out over 0.1 s
 *, keeping their width until they're gone. `isAlwaysShown`
 * is for a folded section's plain total.
 */
export function FleetStageCounts({
	counts,
	onStage,
	switches,
	isAlwaysShown = false,
	...props
}: ComponentProps<"span"> & {
	counts: ProjectStageCounts;
	onStage?: (event: MouseEvent, stage: HeaderStage) => void;
	switches?: ReadonlyMap<FolderStage, boolean>;
	isAlwaysShown?: boolean;
}) {
	const { stages } = counts;
	const pad = stages.length > 6 ? "px-[2px] tracking-[-1px]" : "px-[3px]";
	return (
		<span
			data-fleet-counts=""
			title={describeStageCounts(counts)}
			className={cn(
				"mr-1 ml-auto flex h-4 flex-wrap justify-end gap-x-1.5 overflow-hidden font-normal text-[11px] text-foreground leading-4 tabular-nums",
				stages.length > 1 ? "min-w-14" : "min-w-7",
				switches ? "mr-px h-[20px] gap-x-0 leading-[20px]" : "shrink-[100000]",
				!isAlwaysShown &&
					"transition-opacity duration-100 header-at-rest:w-0 header-at-rest:min-w-0 header-at-rest:opacity-0 header-at-rest:[transition:opacity_100ms,width_0s_100ms_allow-discrete,min-width_0s_100ms]",
			)}
			{...props}
		>
			{stages.length === 0 ? (
				<span className={cn("opacity-70", switches && pad)}>
					{counts.total}
				</span>
			) : (
				stages.map(({ stage, icon, count, marked }) => {
					const isShown = switches?.get(stage);
					const className = cn(
						"rounded-sm",
						switches ? pad : "opacity-70",
						isShown === false && "opacity-40",
						marked > 0 && "font-bold",
					);
					return onStage && (!switches || isShown !== undefined) ? (
						<button
							type="button"
							key={stage}
							data-fleet-stage={stage}
							aria-pressed={isShown}
							onClick={(event) => onStage(event, stage)}
							onDoubleClick={(event) => event.stopPropagation()}
							onKeyDown={(event) => event.stopPropagation()}
							className={cn(
								className,
								"hover:opacity-100",
								switches && "hover:bg-fill-hover",
							)}
						>
							{icon}
							{count}
						</button>
					) : (
						<span key={stage} className={className}>
							{icon}
							{count}
						</span>
					);
				})
			)}
		</span>
	);
}
