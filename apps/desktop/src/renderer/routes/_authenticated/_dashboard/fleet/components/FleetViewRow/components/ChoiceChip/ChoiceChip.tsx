import { cn } from "@superset/ui/utils";
import type { ReactNode } from "react";

/** One of the things the sidebar can show, lit while it does. */
export function ChoiceChip({
	icon,
	label,
	isOn,
	isDisabled = false,
	onClick,
}: {
	icon: ReactNode;
	label: string;
	isOn: boolean;
	isDisabled?: boolean;
	onClick: () => void;
}) {
	return (
		<button
			type="button"
			aria-pressed={isOn}
			aria-label={label}
			disabled={isDisabled}
			onClick={onClick}
			className={cn(
				"flex h-7 items-center justify-center gap-1 rounded-[12px] border text-[11px] transition-colors",
				isOn
					? "border-transparent bg-fill-selected text-foreground"
					: "border-border text-muted-foreground enabled:hover:bg-accent",
			)}
		>
			<span className={cn(!isOn && "opacity-50")}>{icon}</span>
			{label}
		</button>
	);
}
