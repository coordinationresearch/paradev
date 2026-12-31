import { Trans } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/react";
import { HEADER_PILL_CLASS } from "@superset/ui/lib/header-pill";
import { cn } from "@superset/ui/utils";

/** Says this Mac's pages are old, such as after a sleep, so a missing one isn't a surprise. */
export function PagesBehind({ since }: { since: number }) {
	const { formatDateTime } = useFormat();
	const time = formatDateTime(since, { timeStyle: "short" });
	return (
		<div className="relative z-20 h-0">
			<div
				className={cn(
					HEADER_PILL_CLASS,
					"pointer-events-none absolute top-[calc(var(--tab-bar-inset,0px)+6px)] left-2 gap-1.5 px-2.5 text-muted-foreground",
				)}
			>
				<span className="size-1.5 rounded-full bg-amber-500" />
				<Trans>Pages from {time}</Trans>
			</div>
		</div>
	);
}
