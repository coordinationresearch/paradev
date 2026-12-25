import { cn } from "@superset/ui/utils";
import {
	formatElapsed,
	useElapsedSeconds,
} from "../../hooks/useElapsedSeconds";

interface ElapsedTimeProps {
	since: number | undefined;
	format?: (seconds: number) => string;
	className?: string;
}

export function ElapsedTime({
	since,
	format = formatElapsed,
	className,
}: ElapsedTimeProps) {
	const seconds = useElapsedSeconds(since);
	return (
		<span
			className={cn(
				"font-mono text-[11px] tabular-nums text-muted-foreground/80",
				className,
			)}
		>
			{format(seconds)}
		</span>
	);
}
