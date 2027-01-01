import { cn } from "@superset/ui/utils";
import type { ComponentProps, ReactNode } from "react";

/** The one size for Fleet's cards in a chat, the same as ParaDev's link cards. */
export function ChatCard({
	heading,
	time,
	className,
	children,
	...props
}: Omit<ComponentProps<"section">, "title"> & {
	heading: ReactNode;
	time: ReactNode;
}) {
	return (
		<section
			className={cn(
				"space-y-1.5 rounded-chat border border-border bg-muted/40 px-3 py-2.5 font-sans text-sm leading-5",
				className,
			)}
			{...props}
		>
			<div className="flex items-center justify-between gap-3">
				<div className="flex min-w-0 items-center gap-1.5 font-semibold">
					{heading}
				</div>
				<div className="shrink-0 text-muted-foreground text-xs tabular-nums">
					{time}
				</div>
			</div>
			{children}
		</section>
	);
}
