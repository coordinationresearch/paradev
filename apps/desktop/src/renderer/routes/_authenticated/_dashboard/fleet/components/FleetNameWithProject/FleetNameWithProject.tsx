import { cn } from "@superset/ui/utils";
import type { ComponentPropsWithoutRef } from "react";

/**
 * A session's name with its project's after it, muted. The project gives way
 * first: it shortens to 56px, then wraps onto a second line this box cuts
 * off, and only then does the name shorten.
 */
export function FleetNameWithProject({
	projectName,
	className,
	children,
	...props
}: ComponentPropsWithoutRef<"div"> & { projectName: string | null }) {
	return (
		<div
			className={cn(
				"flex h-6 min-w-0 flex-wrap items-center overflow-hidden",
				className,
			)}
			{...props}
		>
			<div className="flex h-6 min-w-0 max-w-full items-center">{children}</div>
			{projectName && (
				<span
					title={projectName}
					data-fleet-project-name=""
					className="ml-1 min-w-0 max-w-max flex-[1_1_3.5rem] truncate text-muted-foreground"
				>
					{projectName}
				</span>
			)}
		</div>
	);
}
