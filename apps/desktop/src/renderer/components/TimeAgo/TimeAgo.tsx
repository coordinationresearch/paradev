import { useFormat } from "@superset/i18n/react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@superset/ui/tooltip";
import { useNow } from "renderer/hooks/useNow";

/** "5m ago", or a date past a week, that keeps counting. Its exact time is on hover. */
export function TimeAgo({
	at,
	className,
}: {
	at: Date | number | string;
	className?: string;
}) {
	const { formatDateTime, formatRelativeOrDate } = useFormat();
	const now = useNow(60_000);
	const date = new Date(at);
	return (
		<Tooltip>
			<TooltipTrigger asChild>
				<time className={className} dateTime={date.toISOString()}>
					{formatRelativeOrDate(date, now)}
				</time>
			</TooltipTrigger>
			<TooltipContent>{formatDateTime(date)}</TooltipContent>
		</Tooltip>
	);
}
