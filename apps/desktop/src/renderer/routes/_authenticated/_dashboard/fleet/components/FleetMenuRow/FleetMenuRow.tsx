import { HEADER_ICON_STROKE_WIDTH } from "@superset/ui/lib/header-controls";
import { MENU_ROW_CLASS } from "@superset/ui/lib/menu";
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
				MENU_ROW_CLASS,
				"flex h-7 w-full items-center gap-2 text-left outline-none transition-colors hover:bg-accent focus-visible:bg-accent aria-expanded:bg-accent",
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
