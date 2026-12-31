import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";

/** The connection pill's look, for what concerns one pane: amber needs the user, gray doesn't. */
export function PaneNotice({
	label,
	note,
	isAmber = false,
	children,
	...data
}: {
	label: string;
	note?: string | null;
	isAmber?: boolean;
	children?: ReactNode;
	"data-unsent-keys"?: string;
	"data-saved-copy"?: string;
}) {
	return (
		<div className="@container flex w-full justify-center">
			<output
				{...data}
				className={cn(
					"pointer-events-auto flex max-w-full items-center gap-2.5 rounded-full border py-1.5 pl-3.5 text-popover-foreground text-sm shadow-xl",
					children
						? "pr-1.5 @max-md:flex-col @max-md:gap-1 @max-md:rounded-2xl @max-md:px-3.5"
						: "pr-3.5",
					isAmber
						? "border-amber-500/60 bg-[color-mix(in_oklab,var(--color-amber-500)_30%,var(--popover))]"
						: "border-border bg-popover",
				)}
			>
				{!isAmber && (
					<span
						aria-hidden="true"
						className="size-1.5 shrink-0 rounded-full bg-muted-foreground/60"
					/>
				)}
				<span className="shrink-0 font-semibold">{label}</span>
				{note && (
					<span className="min-w-0 max-w-full truncate text-popover-foreground/70">
						{note}
					</span>
				)}
				{children && (
					<span className="flex shrink-0 items-center gap-0.5">{children}</span>
				)}
			</output>
		</div>
	);
}
