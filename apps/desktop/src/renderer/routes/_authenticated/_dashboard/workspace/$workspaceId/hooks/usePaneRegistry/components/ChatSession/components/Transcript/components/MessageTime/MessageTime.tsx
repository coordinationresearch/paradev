import { cn } from "@superset/ui/utils";
import { TimeAgo } from "renderer/components/TimeAgo";

export function MessageTime({
	atMs,
	className,
}: {
	atMs: number;
	className?: string;
}) {
	return (
		<TimeAgo at={atMs} className={cn("text-[11px] tabular-nums", className)} />
	);
}
