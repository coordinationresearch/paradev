import { useLingui } from "@lingui/react/macro";
import { WaveSpinner } from "@superset/ui/atoms/WaveSpinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import { ElapsedTime } from "../../../../../components/ElapsedTime";

/**
 * The connection status pill floating over the top of its positioned parent,
 * so it neither shifts the panes nor hides at the bottom edge. The full
 * explanation is in the tooltip.
 */
export function ConnectionPill({
	label,
	detail,
	hostName,
	downSince = null,
	dialing,
	denied = false,
	actions,
	onRetry,
}: {
	label: string;
	detail: string;
	hostName: string;
	downSince: number | null;
	dialing: boolean;
	denied?: boolean;
	actions?: ReactNode;
	onRetry: () => void;
}) {
	const { t } = useLingui();
	return (
		<div className="@container pointer-events-none absolute inset-x-0 top-32 z-20 flex justify-center px-4">
			<Tooltip>
				<TooltipTrigger asChild>
					<div
						aria-live="polite"
						className={cn(
							"pointer-events-auto flex max-w-full items-center gap-2.5 rounded-full border py-1.5 pr-1.5 pl-3.5 text-sm text-popover-foreground shadow-xl",
							denied
								? "border-destructive/60 bg-[color-mix(in_oklab,var(--destructive)_26%,var(--popover))]"
								: dialing
									? "border-amber-500/60 bg-[color-mix(in_oklab,var(--color-amber-500)_30%,var(--popover))]"
									: "border-border bg-popover",
						)}
					>
						{dialing ? (
							<WaveSpinner className="text-amber-500" />
						) : (
							<span
								aria-hidden="true"
								className={cn(
									"size-1.5 shrink-0 rounded-full",
									denied ? "bg-destructive" : "bg-muted-foreground/60",
								)}
							/>
						)}
						<span className="shrink-0 font-semibold @max-md:shrink @max-md:truncate">
							{label}
						</span>
						<span
							className="truncate text-popover-foreground/70 @max-md:hidden"
							title={hostName}
						>
							{hostName}
						</span>
						{dialing && downSince !== null && (
							<span aria-hidden="true" className="flex shrink-0">
								<ElapsedTime
									since={downSince}
									className="font-sans text-sm text-popover-foreground/70"
								/>
							</span>
						)}
						<span className="sr-only">{detail}</span>
						<span
							className={cn(
								"flex shrink-0 items-center",
								actions && "-mr-2.5",
								!denied && "@max-md:hidden",
							)}
						>
							<span
								aria-hidden="true"
								className="h-4 w-px bg-foreground/20 @max-md:hidden"
							/>
							{actions}
						</span>
						<button
							type="button"
							onClick={onRetry}
							className="shrink-0 rounded-full bg-foreground/10 px-2.5 py-0.5 font-medium hover:bg-foreground/20"
						>
							{t({ message: "Retry" })}
						</button>
					</div>
				</TooltipTrigger>
				<TooltipContent side="bottom" className="max-w-xs">
					{detail}
				</TooltipContent>
			</Tooltip>
		</div>
	);
}
