import { Trans, useLingui } from "@lingui/react/macro";
import { useFormat } from "@superset/i18n/react";
import type { FleetSaid } from "shared/types/fleet-said";
import { STAGE_ICON } from "../../utils/queue";
import { saidLine } from "../../utils/saidLine";

/** What the agent said last, then what the user last asked it. */
export function FleetHoverSaid({ said, now }: { said: FleetSaid; now?: Date }) {
	const { t } = useLingui();
	const { formatCompactRelativeTime } = useFormat();
	const { stage, opening, text } = saidLine(said.line);
	const working = said.kind === "submit";
	const label = working ? t({ message: "Working" }) : opening;
	const icon = working ? STAGE_ICON.running : stage && STAGE_ICON[stage];
	const words =
		said.kind === "failed" ? t({ message: "Stopped on an API error" }) : text;

	return (
		<div data-fleet-said="" className="space-y-2">
			<div className="space-y-1">
				<div className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground">
					<span className="min-w-0 truncate font-medium text-foreground">
						{icon && <span className="mr-1">{icon}</span>}
						{label || <Trans>Last reply</Trans>}
					</span>
					<span className="shrink-0 tabular-nums">
						{formatCompactRelativeTime(said.at, now)}
					</span>
				</div>
				{words && (
					<p className="line-clamp-6 break-words text-sm leading-snug">
						{words}
					</p>
				)}
			</div>
			{said.asked && (
				<p className="line-clamp-2 break-words border-l-2 border-border pl-2 text-xs leading-snug text-muted-foreground">
					<Trans>You: {said.asked}</Trans>
				</p>
			)}
		</div>
	);
}
