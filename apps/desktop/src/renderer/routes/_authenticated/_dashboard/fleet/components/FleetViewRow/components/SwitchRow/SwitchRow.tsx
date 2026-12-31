import { Switch } from "@superset/ui/switch";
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
			className="flex h-8 items-center gap-2 rounded-sm px-2 text-sm transition-colors hover:bg-fill-hover"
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
