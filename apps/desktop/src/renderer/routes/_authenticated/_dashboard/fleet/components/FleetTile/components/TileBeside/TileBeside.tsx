import { cn } from "@superset/ui/utils";
import type { CSSProperties, ReactNode } from "react";

/** As KeptTab hides a tab: it keeps its size and scroll, and isn't drawn. */
const HIDDEN: CSSProperties = {
	contentVisibility: "hidden",
	pointerEvents: "none",
};

/** The right half of the big session. Hidden, it stays loaded but takes no keys and no room. */
export function TileBeside({
	isShown,
	children,
}: {
	isShown: boolean;
	children: ReactNode;
}) {
	return (
		<div
			inert={!isShown}
			data-fleet-beside=""
			className={cn(
				"flex min-h-0 w-1/2 min-w-0 shrink-0 border-l",
				isShown
					? "border-border"
					: "absolute inset-y-0 right-0 border-transparent",
			)}
			style={isShown ? undefined : HIDDEN}
		>
			{children}
		</div>
	);
}
