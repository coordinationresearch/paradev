import { useLingui } from "@lingui/react/macro";
import { WaveSpinner } from "@superset/ui/atoms/WaveSpinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";
import { ElapsedTime } from "../../../../../components/ElapsedTime";

/**
 * The connection status pill floating over the middle of its positioned
 * parent, near where the user reads, so it doesn't shift the panes. The full
 * explanation is in the tooltip.
 */
export function ConnectionPill({
	label,
	detail,
	hostName,
	downSince = null,
	note = null,
	dialing,
	denied = false,
	actions,
	onRetry,
	className,
}: {
	label: string;
	detail: string;
	/** Null when the label names the Mac. */
	hostName: string | null;
	downSince: number | null;
	/** Said after the time, or under it in a narrow pane. */
	note?: string | null;
	dialing: boolean;
	denied?: boolean;
	actions?: ReactNode;
	/** Null when there is nothing to retry. */
	onRetry: (() => void) | null;
	className?: string;
}) {
	const { t } = useLingui();
	return (
		<div
			className={cn(
				"@container pointer-events-none absolute inset-x-0 top-1/2 z-20 flex -translate-y-1/2 justify-center px-4",
				className,
			)}
		>
			<Tooltip>
				<TooltipTrigger asChild>
					<div
						aria-live="polite"
						className={cn(
							"pointer-events-auto flex max-w-full items-center gap-2.5 rounded-full border py-1.5 pl-3.5 text-sm text-popover-foreground shadow-xl @max-xs:rounded-2xl",
							onRetry || actions ? "pr-1.5" : "pr-3.5",
							note &&
								"@max-md:max-w-80 @max-md:flex-wrap @max-md:justify-center @max-md:gap-y-0.5 @max-md:rounded-2xl",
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
						<span className="shrink-0 font-semibold @max-md:shrink @max-md:truncate @max-xs:whitespace-normal">
							{label}
						</span>
						{hostName !== null && (
							<span
								className={cn(
									"truncate text-popover-foreground/70",
									note ? "@max-lg:hidden" : "@max-xs:hidden",
								)}
								title={hostName}
							>
								{hostName}
							</span>
						)}
						{dialing && downSince !== null && (
							<span aria-hidden="true" className="flex shrink-0 @max-xs:hidden">
								<ElapsedTime
									since={downSince}
									className="font-sans text-sm text-popover-foreground/70"
								/>
							</span>
						)}
						{note && (
							<span className="truncate text-popover-foreground/70 @max-md:order-last @max-md:basis-full @max-md:text-center">
								{note}
								{hostName !== null && (
									<span className="hidden @max-lg:inline"> · {hostName}</span>
								)}
							</span>
						)}
						<span className="sr-only">{detail}</span>
						{actions && (
							<span
								className={cn(
									"-mr-2.5 flex shrink-0 items-center",
									!denied && "@max-md:hidden",
								)}
							>
								<span
									aria-hidden="true"
									className="h-4 w-px bg-foreground/20 @max-md:hidden"
								/>
								{actions}
							</span>
						)}
						{onRetry && (
							<button
								type="button"
								onClick={onRetry}
								className="shrink-0 rounded-full bg-foreground/10 px-2.5 py-0.5 font-medium hover:bg-foreground/20"
							>
								{t({ message: "Retry" })}
							</button>
						)}
					</div>
				</TooltipTrigger>
				<TooltipContent side="bottom" className="max-w-xs">
					{detail}
				</TooltipContent>
			</Tooltip>
		</div>
	);
}
