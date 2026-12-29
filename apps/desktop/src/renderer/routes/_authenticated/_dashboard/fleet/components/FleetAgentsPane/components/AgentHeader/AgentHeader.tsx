import { useLingui } from "@lingui/react/macro";
import { formatAge } from "@superset/i18n/format";
import { LuArrowUpRight } from "react-icons/lu";
import type { AgentTreeRow } from "../../../../utils/agentTree";
import { engineLabel } from "../../../../utils/engineLabel";

export function AgentHeader({
	row,
	now,
	onGoTo,
}: {
	row: AgentTreeRow;
	now: number;
	/** Absent when its workspace can't be opened. */
	onGoTo?: () => void;
}) {
	const { t } = useLingui();
	const name = row.name || t({ message: "Agent" });
	const detail = [
		engineLabel(row.engine),
		row.hostName,
		formatAge(row.startedAtMs, row.endedAtMs ?? now),
	]
		.filter(Boolean)
		.join(" · ");
	return (
		<div className="flex shrink-0 items-center gap-2 border-b py-1.5 pr-1.5 pl-3 text-xs">
			<span className="min-w-0 flex-1 truncate font-medium" title={name}>
				{name}
			</span>
			<span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
				{detail}
			</span>
			{onGoTo && (
				<button
					type="button"
					aria-label={t({ message: `Go to ${name}` })}
					title={t({ message: "Go to its workspace" })}
					onClick={onGoTo}
					className="flex size-6 shrink-0 items-center justify-center rounded-sm text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:bg-accent"
				>
					<LuArrowUpRight className="size-3.5" />
				</button>
			)}
		</div>
	);
}
