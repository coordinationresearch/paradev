import {
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuRadioItem,
	DropdownMenuSeparator,
} from "@superset/ui/dropdown-menu";
import { cn } from "@superset/ui/utils";
import { Check } from "lucide-react";
import type { ComponentProps } from "react";

export function PullRequestMenuContent({
	className,
	sideOffset = 6,
	...props
}: ComponentProps<typeof DropdownMenuContent>) {
	return (
		<DropdownMenuContent
			sideOffset={sideOffset}
			className={cn("min-w-48", className)}
			{...props}
		/>
	);
}

export function PullRequestMenuItem({
	className,
	...props
}: ComponentProps<typeof DropdownMenuItem>) {
	return <DropdownMenuItem className={className} {...props} />;
}

/** A radio row reads like any other row; the chosen one carries a check at its end. */
export function PullRequestMenuRadioItem({
	className,
	children,
	...props
}: ComponentProps<typeof DropdownMenuRadioItem>) {
	return (
		<DropdownMenuRadioItem
			className={cn("group pl-2 [&>span:first-child]:hidden", className)}
			{...props}
		>
			{children}
			<Check
				aria-hidden
				strokeWidth={2}
				className="invisible ml-auto size-3 shrink-0 group-data-[state=checked]:visible"
			/>
		</DropdownMenuRadioItem>
	);
}

export function PullRequestMenuLabel({
	className,
	...props
}: ComponentProps<typeof DropdownMenuLabel>) {
	return (
		<DropdownMenuLabel
			className={cn("font-normal text-muted-foreground/60", className)}
			{...props}
		/>
	);
}

export function PullRequestMenuSeparator({
	className,
	...props
}: ComponentProps<typeof DropdownMenuSeparator>) {
	return <DropdownMenuSeparator className={cn("mx-2", className)} {...props} />;
}
