import { MENU_ROW_CLASS } from "@superset/ui/lib/menu";
import { Switch } from "@superset/ui/switch";
import { cn } from "@superset/ui/utils";
import { useId } from "react";

export function SwitchRow({
	label,
	shortcut,
	checked,
	onCheckedChange,
}: {
	label: string;
	shortcut?: string;
	checked: boolean;
	onCheckedChange: (checked: boolean) => void;
}) {
	const id = useId();
	return (
		<label
			htmlFor={id}
			className={cn(
				MENU_ROW_CLASS,
				"flex h-7 items-center gap-2 transition-colors hover:bg-accent",
			)}
		>
			<span className="truncate">{label}</span>
			{shortcut && (
				<span aria-hidden className="ml-auto text-muted-foreground text-xs">
					{shortcut}
				</span>
			)}
			<Switch
				id={id}
				aria-label={label}
				checked={checked}
				onCheckedChange={onCheckedChange}
				className={shortcut ? undefined : "ml-auto"}
			/>
		</label>
	);
}
