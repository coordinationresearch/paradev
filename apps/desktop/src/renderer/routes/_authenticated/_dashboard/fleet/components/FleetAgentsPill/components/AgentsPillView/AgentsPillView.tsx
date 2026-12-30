import { Trans, useLingui } from "@lingui/react/macro";
import { HEADER_PILL_CLASS } from "@superset/ui/lib/header-pill";
import { Popover, PopoverContent, PopoverTrigger } from "@superset/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { cn } from "@superset/ui/utils";
import { Bot } from "lucide-react";
import type { ReactNode } from "react";

export function AgentsPillView({
	count,
	isOpen,
	onOpenChange,
	children,
}: {
	count: number;
	isOpen: boolean;
	onOpenChange: (isOpen: boolean) => void;
	children: ReactNode;
}) {
	const { t } = useLingui();
	return (
		<Popover open={isOpen} onOpenChange={onOpenChange}>
			<Tooltip disableHoverableContent>
				<TooltipTrigger asChild>
					<PopoverTrigger asChild>
						<button
							type="button"
							className={cn(
								HEADER_PILL_CLASS,
								"gap-1.5 px-2.5 font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring aria-expanded:bg-foreground/15 aria-expanded:text-foreground",
							)}
						>
							<Bot className="size-3.5 shrink-0" />
							<span className="sr-only">
								<Trans>Agents</Trans>{" "}
							</span>
							<span className="tabular-nums">{count}</span>
						</button>
					</PopoverTrigger>
				</TooltipTrigger>
				<TooltipContent side="bottom">
					<Trans>Agents</Trans>
				</TooltipContent>
			</Tooltip>
			<PopoverContent
				align="end"
				sideOffset={8}
				aria-label={t({ message: "Agents" })}
				className="max-h-[min(480px,var(--radix-popover-content-available-height))] w-80 overflow-y-auto rounded-xl border-border/60 p-1 shadow-sm"
			>
				{children}
			</PopoverContent>
		</Popover>
	);
}
