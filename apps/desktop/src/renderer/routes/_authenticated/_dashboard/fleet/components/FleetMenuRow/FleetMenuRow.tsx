import { HEADER_ICON_STROKE_WIDTH } from "@superset/ui/lib/header-controls";
import { cn } from "@superset/ui/utils";
import type { ComponentProps, ComponentType } from "react";

interface FleetMenuRowProps extends ComponentProps<"button"> {
	icon?: ComponentType<{ className?: string; strokeWidth?: number }>;
	isIconFilled?: boolean;
	isActive?: boolean;
	label: string;
	shortcut?: string;
}

/** A row of the header's popovers. */
export function FleetMenuRow({
	icon: Icon,
	isIconFilled = false,
	isActive = false,
	label,
	shortcut,
	children,
	...props
}: FleetMenuRowProps) {
	return (
		<button
			type="button"
			aria-current={isActive ? "page" : undefined}
			className={cn(
				"flex h-8 w-full items-center gap-2 rounded-sm px-2 text-left text-sm outline-none transition-colors hover:bg-fill-hover focus-visible:bg-fill-hover aria-expanded:bg-fill-hover",
				isActive && "bg-fill-selected",
			)}
			{...props}
		>
			{Icon && (
				<Icon
					className="size-4 shrink-0 text-muted-foreground"
					{...(isIconFilled ? {} : { strokeWidth: HEADER_ICON_STROKE_WIDTH })}
				/>
			)}
			<span className="truncate">{label}</span>
			{children}
			{shortcut && shortcut !== "Unassigned" && (
				<span className="ml-auto text-muted-foreground text-xs">
					{shortcut}
				</span>
			)}
		</button>
	);
}
