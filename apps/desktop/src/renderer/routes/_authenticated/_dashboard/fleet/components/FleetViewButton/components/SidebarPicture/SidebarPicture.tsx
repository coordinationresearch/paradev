import { cn } from "@superset/ui/utils";
import type { CleanLayout } from "../../../../utils/fleetSettings";

/** What the sidebar lists: everything, or one of clean mode's layouts. */
export type SidebarView = "all" | CleanLayout;

type Line = readonly ["title" | "waiting" | "other", width: string];

const LINES: Record<SidebarView, readonly Line[]> = {
	all: [
		["title", "w-2/5"],
		["waiting", "w-4/5"],
		["other", "w-3/5"],
		["other", "w-3/4"],
		["title", "w-1/3"],
		["waiting", "w-2/3"],
		["other", "w-4/5"],
	],
	projects: [
		["title", "w-2/5"],
		["waiting", "w-4/5"],
		["waiting", "w-3/5"],
		["title", "w-1/3"],
		["waiting", "w-3/4"],
		["title", "w-2/5"],
		["waiting", "w-2/3"],
	],
	list: [
		["waiting", "w-4/5"],
		["waiting", "w-3/5"],
		["waiting", "w-3/4"],
		["waiting", "w-2/3"],
		["waiting", "w-4/5"],
		["waiting", "w-3/5"],
		["waiting", "w-3/4"],
	],
};

/** A small drawing of the sidebar in one view. Rows that wait on the user are amber. */
export function SidebarPicture({ view }: { view: SidebarView }) {
	return (
		<span aria-hidden className="flex h-12 flex-col gap-[3px] p-1.5">
			{LINES[view].map(([kind, width], index) => (
				<span
					// biome-ignore lint/suspicious/noArrayIndexKey: a fixed drawing.
					key={index}
					className={cn(
						"h-[3px] shrink-0 rounded-full",
						width,
						kind === "title" && "bg-foreground/90",
						kind === "waiting" && "bg-amber-500 dark:bg-amber-400",
						kind === "other" && "bg-muted-foreground/50",
					)}
				/>
			))}
		</span>
	);
}
