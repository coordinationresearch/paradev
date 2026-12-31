import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import type { ReactNode } from "react";

/** A row's dot. It stays while the row is hovered, and says what it means. */
export function FleetRowDot({
	kind,
	label,
	children,
}: {
	kind: "failed" | "unread" | "new";
	label: string;
	children: ReactNode;
}) {
	return (
		<Tooltip delayDuration={150} disableHoverableContent>
			<TooltipTrigger asChild>
				<span
					role="img"
					data-fleet-dot={kind}
					aria-label={label}
					className="flex h-5 min-w-4 shrink-0 items-center justify-center"
				>
					{children}
				</span>
			</TooltipTrigger>
			<TooltipContent side="top">{label}</TooltipContent>
		</Tooltip>
	);
}
