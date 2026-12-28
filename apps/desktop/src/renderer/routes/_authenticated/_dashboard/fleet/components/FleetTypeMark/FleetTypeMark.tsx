import { cn } from "@superset/ui/utils";
import { TYPE_MARKS, useWorkspaceType } from "../../utils/typeMark";

/**
 * What kind of session a workspace is, as a small gray icon, quieter than the
 * names and the project icons;
 * nothing when Fleet hasn't sorted it. A sidebar row has it at its
 * right edge, a tile and the session bar before the name.
 */
export function FleetTypeMark({
	workspace,
	className,
}: {
	workspace: { id: string; hostId: string };
	className?: string;
}) {
	const type = useWorkspaceType(workspace);
	if (!type) return null;
	const { Icon, label } = TYPE_MARKS[type];
	return (
		<span
			role="img"
			aria-label={label}
			title={label}
			data-fleet-type={type}
			className={cn("shrink-0 text-muted-foreground opacity-55", className)}
		>
			<Icon className="size-[11px]" strokeWidth={2.5} />
		</span>
	);
}
